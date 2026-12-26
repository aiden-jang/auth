import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { Env } from '../env.js';
import type { IssuedSession } from './session.js';

export const SESSION_COOKIE = '__Host-accounts';
const LOCAL_COOKIE = 'accounts_local';
const LEGACY_COOKIE = 'platform_session';

export function legacyEnabled(env: Env) {
  return env.LEGACY_SESSIONS === undefined || env.LEGACY_SESSIONS === 'dual';
}

export function expireLegacy<E extends { Bindings: Env }>(c: Ctx<E>): void {
  deleteCookie(c, LEGACY_COOKIE, {
    path: '/',
    secure: isSecureRequest(c),
    ...(c.env.COOKIE_DOMAIN ? { domain: c.env.COOKIE_DOMAIN } : {}),
  });
}

/*
 * Generic, not a fixed alias: Hono's Context is invariant in its env, so a concrete
 * `Context<{ Bindings: Env }>` rejects every call once the app declares any Variables.
 */
type Ctx<E extends { Bindings: Env }> = Context<E>;

// Whether to set the `Secure` cookie flag. Behind Cloudflare the Worker often sees the request as
// `http` even though the public URL is `https`, so keying off the scheme alone would drop `Secure`
// in prod. Instead treat every real host as secure and only fall back to the scheme for localhost,
// so cookies still flow in local `wrangler dev` (http).
export function isSecureRequest<E extends { Bindings: Env }>(c: Ctx<E>): boolean {
  const { hostname, protocol } = new URL(c.req.url);
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]')
    return protocol === 'https:';
  return true;
}

// Undefined means absent, null means present but unusable. Do not choose by path ordering
// when the same name appears twice, or parse tokens from a comma-joined Cookie header.
function readToken<E extends { Bindings: Env }>(
  c: Ctx<E>,
  name: string,
): string | null | undefined {
  let token: string | undefined;
  for (const pair of c.req.header('Cookie')?.split(';') ?? []) {
    const parts = pair.split(',');
    for (const part of parts) {
      const [key, value, ...extra] = part.split('=');
      if (key?.trim() !== name) continue;
      if (parts.length !== 1 || token !== undefined || value === undefined || extra.length)
        return null;
      token = value.trim();
    }
  }
  if (token === undefined) return;
  return /^[a-zA-Z0-9_-]{43}$/.test(token) ? token : null;
}

export function centralToken<E extends { Bindings: Env }>(c: Ctx<E>) {
  return readToken(c, isSecureRequest(c) ? SESSION_COOKIE : LOCAL_COOKIE);
}

export function legacyToken<E extends { Bindings: Env }>(c: Ctx<E>) {
  return readToken(c, LEGACY_COOKIE);
}

export function setSessionCookie<E extends { Bindings: Env }>(
  c: Ctx<E>,
  session: IssuedSession,
): void {
  const secure = isSecureRequest(c);
  const options = {
    httpOnly: true,
    secure,
    sameSite: 'Lax',
    path: '/',
    expires: session.expiresAt,
  } as const;
  setCookie(c, secure ? SESSION_COOKIE : LOCAL_COOKIE, session.token, options);
  if (!legacyEnabled(c.env) || !session.legacyToken) {
    if (legacyToken(c) !== undefined) expireLegacy(c);
    return;
  }
  setCookie(c, LEGACY_COOKIE, session.legacyToken, {
    ...options,
    ...(c.env.COOKIE_DOMAIN ? { domain: c.env.COOKIE_DOMAIN } : {}),
  });
}

/*
 * Strict, unlike the session cookie's Lax: a session must survive arriving from another site, a
 * ceremony never legitimately does. Takes cross-site completion off the table for free.
 */
export function setChallengeCookie<E extends { Bindings: Env }>(
  c: Ctx<E>,
  name: string,
  id: string,
  ttlMs: number,
): void {
  setCookie(c, name, id, {
    httpOnly: true,
    secure: isSecureRequest(c),
    sameSite: 'Strict',
    path: '/',
    expires: new Date(Date.now() + ttlMs),
  });
}

export function clearChallengeCookie<E extends { Bindings: Env }>(c: Ctx<E>, name: string): void {
  deleteCookie(c, name, { path: '/', secure: isSecureRequest(c) });
}

export function clearSessionCookie<E extends { Bindings: Env }>(c: Ctx<E>): void {
  const secure = isSecureRequest(c);
  deleteCookie(c, secure ? SESSION_COOKIE : LOCAL_COOKIE, { path: '/', secure });
  expireLegacy(c);
}

export { getCookie };
