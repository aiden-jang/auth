import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { generateKeyPair, exportJWK, SignJWT } from 'jose';
import app from '../src/index.js';
import { createDb } from '../src/db/client.js';
import { users, sessions } from '../src/db/schema.js';
import { createSession } from '../src/auth/session.js';
import type { Env } from '../src/env.js';

const clientId = 'test-client';
const base = 'https://accounts.aidenjang.com';
const bindings: Env = {
  ...env,
  APP_URL: base,
  COOKIE_DOMAIN: '.aidenjang.com',
  GOOGLE_CLIENT_ID: clientId,
  GOOGLE_CLIENT_SECRET: 'test-secret',
};
const db = () => createDb(bindings);
let keys: Awaited<ReturnType<typeof generateKeyPair>>;
beforeAll(async () => {
  keys = await generateKeyPair('RS256');
});
afterEach(() => vi.unstubAllGlobals());

async function request(path: string, cookie = '', method = 'GET') {
  const ctx = createExecutionContext();
  const res = await app.fetch(
    new Request(base + path, { method, headers: { cookie, origin: base } }),
    bindings,
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return res;
}
async function begin(session = '', action = '') {
  const res = await request(
    '/auth/google' + (action || '?return_to=https://worth.aidenjang.com/lists'),
    session,
    action ? 'POST' : 'GET',
  );
  const url = new URL(res.headers.get('location') ?? ((await res.json()) as { url: string }).url);
  const params = url.searchParams;
  const header = res.headers.getSetCookie()[0]!;
  expect(header).toMatch(/^__Host-google_/);
  expect(header).not.toContain('Domain=');
  expect(params.get('redirect_uri')).toBe(base + '/auth/google/callback');
  expect(params.get('code_challenge_method')).toBe('S256');
  const cookie = header.split(';')[0]!;
  const verifier = cookie.split('=')[1]!;
  expect(params.get('code_challenge')).toBe(
    Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))).toString(
      'base64url',
    ),
  );
  const finish = async (
    claims: Record<string, unknown> = {},
    current = session,
    query = 'code=abc',
  ) => {
    const now = Math.floor(Date.now() / 1000);
    const token = await new SignJWT({
      sub: 'subject',
      email: 'test@gmail.com',
      email_verified: true,
      nonce: params.get('nonce'),
      iss: 'https://accounts.google.com',
      aud: clientId,
      exp: now + 120,
      iat: now,
      auth_time: now,
      ...claims,
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'test' })
      .sign(keys.privateKey);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input) === 'https://www.googleapis.com/oauth2/v3/certs')
          return Response.json({
            keys: [{ ...(await exportJWK(keys.publicKey)), kid: 'test', alg: 'RS256' }],
          });
        if (
          String(input) === 'https://oauth2.googleapis.com/token' &&
          new URLSearchParams(String(init?.body)).get('code_verifier') === verifier
        )
          return Response.json({ id_token: token });
        throw new Error('Unexpected request');
      }),
    );
    return request(
      '/auth/google/callback?' + query + '&state=' + params.get('state'),
      [cookie, current].filter(Boolean).join('; '),
    );
  };
  return finish;
}
const reason = (res: Response) =>
  new URL(res.headers.get('location') ?? base).searchParams.get('reason');
const signedIn = (res: Response) => {
  const cookies = res.headers.getSetCookie();
  const central = cookies.some((h) => h.startsWith('__Host-accounts='));
  expect(cookies.some((h) => h.startsWith('platform_session='))).toBe(central);
  return central;
};

it('verifies a signed response once and returns to the intended app', async () => {
  const finish = await begin();
  const res = await finish();
  expect(signedIn(res)).toBe(true);
  expect(res.headers.get('location')).toBe('https://worth.aidenjang.com/lists');
  expect(reason(await finish())).toBe('state_mismatch');
});
it('keeps independent browser transactions and a safe cancellation destination', async () => {
  const cancel = await begin(),
    finish = await begin();
  const res = await cancel({}, '', 'error=access_denied');
  expect(reason(res)).toBe('provider_access_denied');
  expect(new URL(res.headers.get('location')!).searchParams.get('return_to')).toBe(
    'https://worth.aidenjang.com/lists',
  );
  expect(signedIn(await finish())).toBe(true);
});
it.each([{ aud: 'other' }, { iss: 'unknown' }, { exp: 1 }, { nonce: 'wrong' }, { azp: 'other' }])(
  'refuses invalid claims %j',
  async (claims) => {
    const res = await (await begin())(claims);
    expect(signedIn(res)).toBe(false);
    expect(reason(res)).toBe('token_exchange');
  },
);
it('refuses missing or unbound state', async () => {
  expect(reason(await request('/auth/google/callback?code=test&state=bad'))).toBe('state_mismatch');
});
it('requires a verified provider email for new accounts and separate verification for third-party addresses', async () => {
  expect(reason(await (await begin())({ email_verified: false }))).toBe('email_unverified');
  expect(signedIn(await (await begin())({ email: 'user@example.org' }))).toBe(true);
  expect((await db().select().from(users).get())?.emailVerified).toBe(false);
});
async function local(googleId: string | null = null) {
  const id = crypto.randomUUID();
  await db().insert(users).values({
    id,
    googleId,
    email: 'test@gmail.com',
    displayName: 'Owner',
    passwordHash: 'fixture',
  });
  return '__Host-accounts=' + (await createSession(db(), id)).token;
}
it('requires explicit linking and rejects a switched session', async () => {
  const session = await local();
  expect(reason(await (await begin())())).toBe('link_required');
  const other =
    '__Host-accounts=' +
    (await createSession(db(), (await db().select().from(users).get())!.id)).token;
  expect(reason(await (await begin(session, '/link'))({}, other))).toBe('session_changed');
  expect((await db().select().from(users).get())?.googleId).toBeNull();
  const res = await (await begin(session, '/link'))({ email: 'another@gmail.com' });
  expect(reason(res)).toBeNull();
  expect((await db().select().from(users).get())?.googleId).toBe('subject');
  expect((await request('/auth/google/link', session, 'POST')).status).toBe(409);
});
it('checks freshness at both ends of linking', async () => {
  const session = await local();
  const finish = await begin(session, '/link');
  await db().update(sessions).set({ reauthAt: null });
  expect(reason(await finish())).toBe('fresh_proof_required');
  expect((await request('/auth/google/link', session, 'POST')).status).toBe(403);
});
it('requires recent provider authentication by the same subject for step-up', async () => {
  const session = await local('subject');
  await db().update(sessions).set({ reauthAt: null });
  for (const claims of [{ auth_time: 1 }, { sub: 'other' }, { auth_time: undefined }]) {
    expect(reason(await (await begin(session, '/reauth'))(claims))).toBe('fresh_proof_required');
  }
  expect((await db().select().from(sessions).get())?.reauthAt).toBeNull();
  expect(reason(await (await begin(session, '/reauth'))())).toBeNull();
  expect(
    (await db().select().from(sessions).where(eq(sessions.proofMethod, 'google')).get())?.reauthAt,
  ).toBeTruthy();
});
