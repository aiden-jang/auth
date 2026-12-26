import { Hono } from 'hono';
import { and, eq, isNull, lt, exists, gt } from 'drizzle-orm';
import { deleteCookie, setCookie } from 'hono/cookie';
import { createDb } from '../db/client.js';
import { googleTransactions, users, sessions } from '../db/schema.js';
import { createSession, validateSession } from '../auth/session.js';
import { getCookie, isSecureRequest, centralToken } from '../auth/cookie.js';
import {
  googleAuthUrl,
  googleCallbackUrl,
  exchangeGoogleCode,
  upsertGoogleUser,
  safeAppRedirect,
} from '../auth/google.js';
import { generateToken, hashToken } from '../auth/token.js';
import { isFresh, stampReauth, SUDO_WINDOW_MS } from '../auth/stepUp.js';
import { recordSecurityEvent } from '../securityEvents.js';
import { writeEvent } from '../events.js';
import {
  deliverSignInAlert,
  replaceBrowserSession,
  deliverCredentialAlert,
  newSignInAlert,
  sessionMeta,
  needsStepUp,
  overLimit,
  rateLimited,
  type Ctx,
  type Env2,
  unauthenticated,
  MIN,
} from '../http/context.js';

const app = new Hono<Env2>();
const cookieName = (c: Ctx, state: string) =>
  (isSecureRequest(c) ? '__Host-' : '') + 'google_' + state;
const base = (c: Ctx) => c.env.APP_URL ?? 'https://accounts.aidenjang.com';
type Purpose = 'login' | 'link' | 'reauth';

async function start(c: Ctx, purpose: Purpose, returnTo: string) {
  if (!c.env.GOOGLE_CLIENT_ID || !c.env.GOOGLE_CLIENT_SECRET)
    return c.json({ error: 'GOOGLE_DISABLED' }, 404);
  if (await overLimit(c, 'google', 30, 10 * MIN)) return rateLimited(c);
  const db = createDb(c.env);
  const token = centralToken(c);
  let userId = null,
    sessionId = null;
  if (purpose !== 'login') {
    const me = token ? await validateSession(db, token) : null;
    if (!me || !token) return unauthenticated(c);
    if (purpose === 'link') {
      const stale = await needsStepUp(c, db, token, me.hasPassword);
      if (stale) return stale;
      if (me.hasGoogle) return c.json({ error: 'ALREADY_CONNECTED' }, 409);
    } else if (!me.hasGoogle) return c.json({ error: 'NOT_CONNECTED' }, 409);
    userId = me.id;
    sessionId = await hashToken(token);
  }
  const state = crypto.randomUUID();
  const verifier = generateToken();
  const nonce = generateToken();
  const now = new Date();
  const destination = safeAppRedirect(returnTo, base(c));
  await db.batch([
    db.delete(googleTransactions).where(lt(googleTransactions.expiresAt, now)),
    db.insert(googleTransactions).values({
      id: await hashToken(state + verifier),
      purpose,
      nonce,
      userId,
      sessionId,
      destination,
      createdAt: now,
      expiresAt: new Date(now.getTime() + 10 * MIN),
    }),
  ]);
  setCookie(c, cookieName(c, state), verifier, {
    httpOnly: true,
    secure: isSecureRequest(c),
    sameSite: 'Lax',
    path: '/',
    maxAge: 600,
  });
  const url = await googleAuthUrl(
    c.env.GOOGLE_CLIENT_ID,
    googleCallbackUrl(base(c)),
    state,
    nonce,
    verifier,
    purpose === 'reauth',
  );
  if (purpose === 'login') writeEvent(c.env, 'sign_in_started', 'google');
  return purpose === 'login' ? c.redirect(url) : c.json({ url });
}

app.get('/auth/google', (c) => {
  if (c.req.query('link')) return c.redirect(new URL('/account#account-security', base(c)).href);
  return start(c, 'login', c.req.query('return_to') ?? '');
});
app.post('/auth/google/link', (c) => start(c, 'link', '/account#account-security'));
app.post('/auth/google/reauth', async (c) => {
  const body = await c.req.json<{ returnTo?: string }>().catch(() => null);
  return start(
    c,
    'reauth',
    typeof body?.returnTo === 'string' ? body.returnTo : '/account#account-security',
  );
});

app.get('/auth/google/callback', async (c) => {
  const db = createDb(c.env);
  const state = c.req.query('state');
  const name = state && /^[a-f0-9-]{36}$/.test(state) ? cookieName(c, state) : null;
  const verifier = name ? getCookie(c, name) : undefined;
  if (name) deleteCookie(c, name, { path: '/', secure: isSecureRequest(c) });
  const [tx] =
    state && verifier
      ? await db
          .delete(googleTransactions)
          .where(eq(googleTransactions.id, await hashToken(state + verifier)))
          .returning()
      : [];
  const ui = base(c);
  function fail(reason: string) {
    writeEvent(c.env, 'google_callback_failed', tx?.purpose ?? 'unknown', reason);
    const dest = new URL(tx && tx.purpose !== 'login' ? '/account#account-security' : '/login', ui);
    dest.searchParams.set('error', 'google_failed');
    dest.searchParams.set('reason', reason);
    if (tx?.purpose === 'login' && tx.destination !== new URL('/account', ui).href)
      dest.searchParams.set('return_to', tx.destination);
    return c.redirect(dest.href);
  }
  if (!verifier || !tx || tx.expiresAt.getTime() <= Date.now()) return fail('state_mismatch');
  if (c.req.query('error'))
    return fail(
      c.req.query('error') === 'access_denied' ? 'provider_access_denied' : 'provider_error',
    );
  const code = c.req.query('code');
  if (!code || !c.env.GOOGLE_CLIENT_ID || !c.env.GOOGLE_CLIENT_SECRET)
    return fail('missing_params');
  const cookie = centralToken(c);
  if (tx.sessionId && (!cookie || tx.sessionId !== (await hashToken(cookie))))
    return fail('session_changed');
  const identity = await exchangeGoogleCode(
    c.env.GOOGLE_CLIENT_ID,
    c.env.GOOGLE_CLIENT_SECRET,
    code,
    googleCallbackUrl(ui),
    tx.nonce,
    verifier,
  );
  if (!identity) return fail('token_exchange');
  const at = identity.authenticatedAt;
  const age = Date.now() - (at?.getTime() ?? 0);
  const recent = age >= 0 && age < SUDO_WINDOW_MS;
  const meta = sessionMeta(c);
  if (tx.purpose !== 'login') {
    if (!cookie || !tx.sessionId || !tx.userId) return fail('session_changed');
    const me = await validateSession(db, cookie);
    if (!me || me.id !== tx.userId) return fail('session_changed');
    if (tx.purpose === 'reauth') {
      const owner = await db
        .select({ sub: users.googleId })
        .from(users)
        .where(eq(users.id, me.id))
        .get();
      if (owner?.sub !== identity.sub || !recent || !at || at < tx.createdAt)
        return fail('fresh_proof_required');
      await stampReauth(db, cookie, 'google', at);
    } else {
      if (!identity.emailVerified || !(await isFresh(db, cookie)))
        return fail('fresh_proof_required');
      const taken = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.googleId, identity.sub))
        .get();
      if (taken) return fail('google_already_linked');
      try {
        const [changed] = await db
          .update(users)
          .set({
            googleId: identity.sub,
            updatedAt: new Date(),
            ...(identity.authoritative && identity.email === me.email
              ? { emailVerified: true }
              : {}),
          })
          .where(
            and(
              eq(users.id, me.id),
              isNull(users.googleId),
              exists(
                db
                  .select({ id: sessions.id })
                  .from(sessions)
                  .where(
                    and(
                      eq(sessions.id, tx.sessionId),
                      eq(sessions.kind, 'central'),
                      gt(sessions.expiresAt, new Date()),
                    ),
                  ),
              ),
            ),
          )
          .returning({ id: users.id });
        if (!changed) return fail('session_changed');
      } catch {
        return fail('link_failed');
      }
      await recordSecurityEvent(db, me.id, 'google_connected', meta);
      deliverCredentialAlert(c, me.email, 'google_connected', meta);
    }
  } else {
    const user = await upsertGoogleUser(db, identity);
    if (!user) return fail(identity.emailVerified ? 'link_required' : 'email_unverified');
    const alert = await newSignInAlert(
      db,
      user.id,
      meta,
      new URL('/account?security=review#active-sessions', ui).href,
      'google',
    );
    const session = await createSession(db, user.id, meta, {
      method: 'google',
      verified: recent,
      ...(at ? { at } : {}),
    });
    writeEvent(c.env, 'signed_in', 'google');
    await recordSecurityEvent(db, user.id, 'signed_in', meta, 'google');
    deliverSignInAlert(c, user.email, alert);
    await replaceBrowserSession(c, db, session);
  }
  return c.redirect(safeAppRedirect(tx.destination, ui));
});

export default app;
