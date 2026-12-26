import { eq } from 'drizzle-orm';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { approvedDestination } from '../../../shared/destinations.js';
import type { DB } from '../db/client.js';
import { users } from '../db/schema.js';

const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

export interface GoogleIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
  authoritative: boolean;
  name: string;
  authenticatedAt?: Date;
}

interface AuthedUser {
  id: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
}

export function safeAppRedirect(returnTo: string, base: string): string {
  return approvedDestination(returnTo, base) ?? new URL('/account', base).href;
}

export function googleCallbackUrl(base: string): string {
  const url = new URL('/auth/google/callback', base);
  if (!['localhost', '127.0.0.1'].includes(url.hostname)) url.protocol = 'https:';
  return url.href;
}

export async function googleAuthUrl(
  clientId: string,
  redirectUri: string,
  state: string,
  nonce: string,
  verifier: string,
  reauth: boolean,
): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    nonce,
    code_challenge_method: 'S256',
    code_challenge: Buffer.from(digest).toString('base64url'),
    prompt: 'select_account',
    claims: JSON.stringify({ id_token: { auth_time: { essential: reauth } } }),
    ...(reauth ? { max_age: '0' } : {}),
  });
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + params;
}

export async function exchangeGoogleCode(
  clientId: string,
  clientSecret: string,
  code: string,
  redirectUri: string,
  nonce: string,
  verifier: string,
): Promise<GoogleIdentity | null> {
  try {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        code_verifier: verifier,
      }),
    });
    if (!res.ok) {
      console.error('[google] token exchange HTTP', res.status);
      return null;
    }
    const data = (await res.json()) as { id_token?: string };
    if (!data.id_token) {
      console.error('[google] missing identity token');
      return null;
    }
    const { payload } = await jwtVerify(data.id_token, keys, {
      algorithms: ['RS256'],
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      audience: clientId,
      requiredClaims: ['exp', 'iat', 'sub', 'nonce'],
    });
    const { sub, email, azp, hd, auth_time } = payload;
    if (
      !sub ||
      typeof sub !== 'string' ||
      typeof email !== 'string' ||
      !email.trim() ||
      payload.nonce !== nonce ||
      (azp !== undefined && azp !== clientId) ||
      (Array.isArray(payload.aud) && payload.aud.length > 1 && azp !== clientId)
    )
      return null;
    const address = email.trim().toLowerCase();
    return {
      sub,
      email: address,
      emailVerified: payload.email_verified === true,
      authoritative: address.endsWith('@gmail.com') || (typeof hd === 'string' && hd.length > 0),
      name:
        typeof payload.name === 'string' && payload.name.trim()
          ? payload.name.trim().slice(0, 80)
          : address,
      ...(typeof auth_time === 'number' && Number.isSafeInteger(auth_time)
        ? { authenticatedAt: new Date(auth_time * 1000) }
        : {}),
    };
  } catch {
    console.error('[google] identity verification failed');
    return null;
  }
}

export async function upsertGoogleUser(
  db: DB,
  identity: GoogleIdentity,
): Promise<AuthedUser | null> {
  const fields = {
    id: users.id,
    email: users.email,
    displayName: users.displayName,
    emailVerified: users.emailVerified,
  };
  const existing = await db
    .select(fields)
    .from(users)
    .where(eq(users.googleId, identity.sub))
    .get();
  if (existing) return existing;
  if (!identity.emailVerified) return null;
  // A collision on email requires the owner's explicit Connect action.
  const [created] = await db
    .insert(users)
    .values({
      id: crypto.randomUUID(),
      email: identity.email,
      googleId: identity.sub,
      displayName: identity.name,
      emailVerified: identity.authoritative,
    })
    .onConflictDoNothing()
    .returning(fields);
  return created ?? null;
}
