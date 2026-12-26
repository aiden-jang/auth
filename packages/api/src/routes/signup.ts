/* Getting in for the first time, and proving the address afterwards. */
import { Hono } from 'hono';
import { writeEvent } from '../events.js';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { createDb } from '../db/client.js';
import { users } from '../db/schema.js';
import { passwordIssue } from '../../../shared/passwordPolicy.js';
import { hashPassword, needsUpgrade, verifyPassword } from '../auth/password.js';
import { createPasswordSession } from '../auth/session.js';
import { setSessionCookie } from '../auth/cookie.js';
import { consumeToken, issueToken } from '../auth/verification.js';
import { sendEmail } from '../email.js';
import { renderEmail } from '../emailLayout.js';
import { returnAppName } from '../returnApp.js';
import { recordSecurityEvent } from '../securityEvents.js';
import {
  deliverSignInAlert,
  link,
  MIN,
  newSignInAlert,
  overLimit,
  recipientLimited,
  rateLimited,
  publicUser,
  sessionMeta,
  signedIn,
  turnstileOk,
  unauthenticated,
  type Env2,
} from '../http/context.js';

const app = new Hono<Env2>();

/*
 * A precomputed hash so a login for a missing email costs the same as a real verify
 * (no account enumeration via timing). Computed once, lazily.
 */
const dummyHashes = new Map<string, Promise<string>>();
function getDummyHash(cost: string | undefined) {
  const key = cost ?? 'legacy';
  const value = dummyHashes.get(key) ?? hashPassword('timing-equalizer', cost);
  dummyHashes.set(key, value);
  return value;
}

const registerBody = z.object({
  email: z.string().email(),
  password: z.string().max(400),
  displayName: z.string().trim().min(1).max(80),
  turnstileToken: z.string().optional(),
  returnTo: z.string().optional(),
});

app.post('/auth/register', async (c) => {
  if (await overLimit(c, 'register', 10, 60 * MIN)) return rateLimited(c);
  const parsed = registerBody.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success)
    return c.json({ error: 'ValidationError', issues: parsed.error.flatten() }, 400);
  if (!(await turnstileOk(c, parsed.data.turnstileToken)))
    return c.json({ error: 'TURNSTILE_FAILED', message: 'Please complete the challenge.' }, 400);

  const db = createDb(c.env);
  const email = parsed.data.email.trim().toLowerCase();
  const displayName = parsed.data.displayName.trim();
  const issue = passwordIssue(parsed.data.password);
  if (issue) return c.json({ error: 'PASSWORD_POLICY', message: issue }, 400);
  if (await recipientLimited(c, 'register', email, 5, 60 * MIN)) return rateLimited(c);

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .get();
  if (existing)
    return c.json({ error: 'EMAIL_TAKEN', message: 'That email is already registered.' }, 409);

  const id = crypto.randomUUID();
  const passwordHash = await hashPassword(parsed.data.password, c.env.PASSWORD_ITERATIONS);
  await db.insert(users).values({
    id,
    email,
    passwordHash,
    displayName,
  });
  const meta = sessionMeta(c);
  const session = await createPasswordSession(db, id, passwordHash, meta);
  if (!session) return unauthenticated(c);
  const { token, expiresAt } = session;
  await recordSecurityEvent(db, id, 'account_created', meta);
  writeEvent(c.env, 'account_created', 'password');
  setSessionCookie(c, token, expiresAt);

  const verifyToken = await issueToken(db, id, 'verify');
  await sendEmail(c.env, {
    to: email,
    subject: 'Verify your email',
    ...renderEmail({
      reason: 'sign-up',
      preheader: 'Confirm this address to finish setting up your aidenjang account.',
      heading: 'Confirm your email',
      paragraphs: ['Confirm this address to finish setting up your aidenjang account.'],
      action: {
        label: 'Confirm my email',
        url: link(c.env, '/verify-email', verifyToken, parsed.data.returnTo),
        validity: 'This link lasts 24 hours.',
      },
      footnote: 'If you did not create an account, ignore this and nothing happens.',
      app: returnAppName(parsed.data.returnTo),
    }),
  });

  return c.json(
    { user: { id, email, displayName, emailVerified: false, hasPassword: true, hasGoogle: false } },
    201,
  );
});

const loginBody = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(400),
  turnstileToken: z.string().optional(),
});

app.post('/auth/login', async (c) => {
  if (await overLimit(c, 'login', 10, 5 * MIN)) return rateLimited(c);
  const parsed = loginBody.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success)
    return c.json({ error: 'ValidationError', issues: parsed.error.flatten() }, 400);
  if (!(await turnstileOk(c, parsed.data.turnstileToken)))
    return c.json({ error: 'TURNSTILE_FAILED', message: 'Please complete the challenge.' }, 400);

  const db = createDb(c.env);
  const email = parsed.data.email.trim().toLowerCase();
  if (await recipientLimited(c, 'login', email, 20, 5 * MIN)) return rateLimited(c);
  const user = await db.select().from(users).where(eq(users.email, email)).get();
  const cost = c.env.PASSWORD_ITERATIONS;
  writeEvent(c.env, 'sign_in_started', 'password');
  const matches = await verifyPassword(
    user?.passwordHash ?? (await getDummyHash(cost)),
    parsed.data.password,
  );
  if (!matches || !user?.passwordHash)
    return c.json({ error: 'INVALID_CREDENTIALS', message: 'Wrong email or password.' }, 401);
  if (needsUpgrade(user.passwordHash, cost)) {
    const upgraded = await hashPassword(parsed.data.password, cost);
    const [updated] = await db
      .update(users)
      .set({ passwordHash: upgraded })
      .where(and(eq(users.id, user.id), eq(users.passwordHash, user.passwordHash)))
      .returning({ id: users.id });
    if (!updated) return unauthenticated(c);
    user.passwordHash = upgraded;
    writeEvent(c.env, 'password_upgraded');
  }
  const meta = sessionMeta(c);
  const alert = await newSignInAlert(
    db,
    user.id,
    meta,
    new URL(
      '/account?security=review#active-sessions',
      c.env.APP_URL ?? new URL(c.req.url).origin,
    ).toString(),
    'password',
  );
  const session = await createPasswordSession(db, user.id, user.passwordHash, meta);
  if (!session) return unauthenticated(c);
  const { token, expiresAt } = session;
  await recordSecurityEvent(db, user.id, 'signed_in', meta, 'password');
  writeEvent(c.env, 'signed_in', 'password');
  deliverSignInAlert(c, user.email, alert);
  setSessionCookie(c, token, expiresAt);
  return c.json({
    user: publicUser({
      ...user,
      hasPassword: user.passwordHash != null,
      hasGoogle: user.googleId != null,
    }),
  });
});

app.post('/auth/verify-email', async (c) => {
  if (await overLimit(c, 'verify-email', 20, 10 * MIN)) return rateLimited(c);
  const parsed = z
    .object({ token: z.string().min(1) })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'ValidationError' }, 400);
  const db = createDb(c.env);
  const userId = await consumeToken(db, parsed.data.token, 'verify');
  if (!userId)
    return c.json(
      { error: 'INVALID_TOKEN', message: 'That verification link is invalid or expired.' },
      400,
    );
  await db
    .update(users)
    .set({ emailVerified: true, updatedAt: new Date() })
    .where(eq(users.id, userId));
  await recordSecurityEvent(db, userId, 'email_verified', sessionMeta(c));
  return c.json({ ok: true });
});

const resendBody = z.object({ returnTo: z.string().optional() });

app.post('/auth/resend-verification', async (c) => {
  if (await overLimit(c, 'resend-verify', 5, 60 * MIN)) return rateLimited(c);
  const db = createDb(c.env);
  const user = await signedIn(c, db);
  if (!user) return unauthenticated(c);
  if (user.emailVerified) return c.json({ ok: true, alreadyVerified: true });
  const parsed = resendBody.safeParse(c.req.raw.body ? await c.req.json().catch(() => null) : {});
  if (!parsed.success) return c.json({ error: 'ValidationError' }, 400);
  if (await recipientLimited(c, 'resend-verify', user.email, 5, 60 * MIN)) return rateLimited(c);
  const { returnTo } = parsed.data;
  const token = await issueToken(db, user.id, 'verify');
  const sent = await sendEmail(c.env, {
    to: user.email,
    subject: 'Verify your email',
    ...renderEmail({
      reason: 'sign-up',
      preheader: 'Confirm this address for your aidenjang account.',
      heading: 'Confirm your email',
      paragraphs: ['Here is a fresh link to confirm your email.'],
      action: {
        label: 'Confirm my email',
        url: link(c.env, '/verify-email', token, returnTo),
        validity: 'This link lasts 24 hours.',
      },
      app: returnAppName(returnTo),
    }),
  });
  if (!sent) {
    return c.json(
      {
        error: 'EMAIL_UNAVAILABLE',
        message: 'Couldn’t send the verification email. Try again shortly.',
      },
      503,
    );
  }
  return c.json({ ok: true });
});

export default app;
