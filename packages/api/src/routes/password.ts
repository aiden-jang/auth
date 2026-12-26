/* Everything that turns on knowing a password: forgetting it, resetting it, proving it. */
import { Hono } from 'hono';
import { writeEvent } from '../events.js';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { createDb } from '../db/client.js';
import { users } from '../db/schema.js';
import { passwordIssue } from '../../../shared/passwordPolicy.js';
import { replacePassword } from '../auth/passwordUpdate.js';
import { verifyPassword } from '../auth/password.js';
import { createPasswordSession, validateSession } from '../auth/session.js';
import { getCookie, SESSION_COOKIE, setSessionCookie } from '../auth/cookie.js';
import { issueToken } from '../auth/verification.js';
import { stampReauth, sudoUntil } from '../auth/stepUp.js';
import { sendEmail } from '../email.js';
import { renderEmail } from '../emailLayout.js';
import { returnAppName } from '../returnApp.js';
import { recordSecurityEvent } from '../securityEvents.js';
import {
  deliverCredentialAlert,
  link,
  MIN,
  needsStepUp,
  overLimit,
  recipientLimited,
  rateLimited,
  sessionMeta,
  turnstileOk,
  unauthenticated,
  type Env2,
} from '../http/context.js';

const app = new Hono<Env2>();

const forgotBody = z.object({
  email: z.string().email(),
  turnstileToken: z.string().optional(),
  returnTo: z.string().optional(),
});

// Always 200, whether or not the email exists (no account enumeration).
app.post('/auth/forgot-password', async (c) => {
  if (await overLimit(c, 'forgot', 5, 60 * MIN)) return rateLimited(c);
  const parsed = forgotBody.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'ValidationError' }, 400);
  if (!(await turnstileOk(c, parsed.data.turnstileToken)))
    return c.json({ error: 'TURNSTILE_FAILED', message: 'Please complete the challenge.' }, 400);

  const db = createDb(c.env);
  const email = parsed.data.email.trim().toLowerCase();
  if (await recipientLimited(c, 'forgot', email, 5, 60 * MIN)) return c.json({ ok: true });
  writeEvent(c.env, 'reset_requested');
  const user = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).get();
  if (user) {
    const token = await issueToken(db, user.id, 'reset');
    await sendEmail(c.env, {
      to: email,
      subject: 'Reset your aidenjang password',
      ...renderEmail({
        reason: 'password-reset',
        preheader: 'Choose a new password for your aidenjang account.',
        heading: 'Reset your password',
        paragraphs: ['Somebody asked to reset the password on your aidenjang account.'],
        action: {
          label: 'Choose a new password',
          url: link(c.env, '/reset-password', token, parsed.data.returnTo),
          validity: 'This link lasts one hour and works once.',
        },
        // Named as a thing not to forward, because a reset link is a password until it is used.
        footnote: [
          'If that was not you, you can ignore this. Your password does not change until somebody opens this link and sets a new one.',
          'Anybody who has it can set your password, so do not forward it.',
        ],
        app: returnAppName(parsed.data.returnTo),
      }),
    });
  }
  return c.json({ ok: true });
});

app.post('/auth/reset-password', async (c) => {
  if (await overLimit(c, 'reset', 10, 5 * MIN)) return rateLimited(c);
  const parsed = z
    .object({ token: z.string().min(1), newPassword: z.string().max(400) })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success)
    return c.json({ error: 'ValidationError', issues: parsed.error.flatten() }, 400);
  const db = createDb(c.env);
  const issue = passwordIssue(parsed.data.newPassword);
  if (issue) return c.json({ error: 'PASSWORD_POLICY', message: issue }, 400);
  const changed = await replacePassword(
    db,
    { reset: parsed.data.token },
    parsed.data.newPassword,
    c.env.PASSWORD_ITERATIONS,
  );
  if (!changed)
    return c.json(
      { error: 'INVALID_TOKEN', message: 'That reset link is invalid or expired.' },
      400,
    );
  const meta = sessionMeta(c);
  await recordSecurityEvent(db, changed.id, 'password_reset', meta);
  writeEvent(c.env, 'password_reset');
  deliverCredentialAlert(
    c,
    changed.email,
    changed.adding ? 'password_added' : 'password_changed',
    meta,
  );
  return c.json({ ok: true });
});

app.post('/auth/reauth', async (c) => {
  if (await overLimit(c, 'reauth', 5, 5 * MIN)) return rateLimited(c);
  const cookie = getCookie(c, SESSION_COOKIE);
  const db = createDb(c.env);
  const me = cookie ? await validateSession(db, cookie) : null;
  if (!me || !cookie) return unauthenticated(c);

  const parsed = z
    .object({ password: z.string().min(1).max(400) })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success)
    return c.json({ error: 'ValidationError', issues: parsed.error.flatten() }, 400);

  const row = await db.select().from(users).where(eq(users.id, me.id)).get();
  if (!row) return unauthenticated(c);
  if (!row.passwordHash)
    return c.json(
      { error: 'NO_PASSWORD', message: 'This account has no password to confirm with.' },
      400,
    );
  if (!(await verifyPassword(row.passwordHash, parsed.data.password)))
    return c.json({ error: 'INVALID_CREDENTIALS', message: 'That password is not right.' }, 400);

  await stampReauth(db, cookie);
  return c.json({ ok: true, sudoUntil: (await sudoUntil(db, cookie))?.toISOString() ?? null });
});

// Change the password for the signed-in user. Requires the current password
// (so a hijacked-but-idle session can't silently lock the owner out), then
// rotates every session and re-establishes this device — signing the user out
// everywhere else, same as a reset.
app.post('/auth/change-password', async (c) => {
  if (await overLimit(c, 'change-password', 10, 5 * MIN)) return rateLimited(c);
  const cookie = getCookie(c, SESSION_COOKIE);
  const db = createDb(c.env);
  const sessionUser = cookie ? await validateSession(db, cookie) : null;
  if (!sessionUser) return unauthenticated(c);

  const parsed = z
    .object({ currentPassword: z.string().min(1).max(400), newPassword: z.string().max(400) })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success)
    return c.json({ error: 'ValidationError', issues: parsed.error.flatten() }, 400);

  const row = await db.select().from(users).where(eq(users.id, sessionUser.id)).get();
  if (!row) return unauthenticated(c);
  if (!row.passwordHash)
    return c.json(
      {
        error: 'NO_PASSWORD',
        message: 'This account signs in with Google; there is no password to change.',
      },
      400,
    );
  if (!(await verifyPassword(row.passwordHash, parsed.data.currentPassword)))
    return c.json(
      { error: 'INVALID_CREDENTIALS', message: 'Your current password is wrong.' },
      400,
    );

  const issue = passwordIssue(parsed.data.newPassword);
  if (issue) return c.json({ error: 'PASSWORD_POLICY', message: issue }, 400);
  const changed = await replacePassword(
    db,
    { userId: row.id, previous: row.passwordHash, session: cookie! },
    parsed.data.newPassword,
    c.env.PASSWORD_ITERATIONS,
  );
  if (!changed) return unauthenticated(c);
  const meta = sessionMeta(c);
  const session = await createPasswordSession(db, row.id, changed.passwordHash, meta);
  if (!session) return unauthenticated(c);
  const { token, expiresAt } = session;
  await recordSecurityEvent(db, row.id, 'password_changed', meta);
  writeEvent(c.env, 'password_changed');
  setSessionCookie(c, token, expiresAt);
  deliverCredentialAlert(c, row.email, 'password_changed', meta);
  return c.json({ ok: true });
});

/*
 * Add a password to a Google-only account. No current password exists to verify, so a fresh session
 * stands in for it -- see the chain this closes in auth/stepUp.ts.
 */
app.post('/auth/set-password', async (c) => {
  if (await overLimit(c, 'set-password', 10, 5 * MIN)) return rateLimited(c);
  const cookie = getCookie(c, SESSION_COOKIE);
  const db = createDb(c.env);
  const sessionUser = cookie ? await validateSession(db, cookie) : null;
  if (!sessionUser) return unauthenticated(c);

  const parsed = z
    .object({ newPassword: z.string().max(400) })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success)
    return c.json({ error: 'ValidationError', issues: parsed.error.flatten() }, 400);

  const row = await db.select().from(users).where(eq(users.id, sessionUser.id)).get();
  if (!row) return unauthenticated(c);
  if (row.passwordHash)
    return c.json(
      {
        error: 'PASSWORD_EXISTS',
        message: 'This account already has a password. Use change password instead.',
      },
      400,
    );
  const stale = await needsStepUp(c, db, cookie!, false);
  if (stale) return stale;

  const issue = passwordIssue(parsed.data.newPassword);
  if (issue) return c.json({ error: 'PASSWORD_POLICY', message: issue }, 400);
  const changed = await replacePassword(
    db,
    { userId: row.id, previous: row.passwordHash, session: cookie! },
    parsed.data.newPassword,
    c.env.PASSWORD_ITERATIONS,
  );
  if (!changed) return unauthenticated(c);
  const meta = sessionMeta(c);
  const session = await createPasswordSession(db, row.id, changed.passwordHash, meta);
  if (!session) return unauthenticated(c);
  const { token, expiresAt } = session;
  setSessionCookie(c, token, expiresAt);
  await recordSecurityEvent(db, row.id, 'password_added', meta);
  writeEvent(c.env, 'password_added');
  deliverCredentialAlert(c, row.email, 'password_added', meta);
  return c.json({ ok: true });
});

export default app;
