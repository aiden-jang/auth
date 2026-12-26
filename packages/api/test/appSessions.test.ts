import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test';
import { beforeEach, expect, it } from 'vitest';
import app, { BloomnoteSessions, WorthSessions } from '../src/index.js';
import { createDb } from '../src/db/client.js';
import { appGrants, appSessions, sessions, users } from '../src/db/schema.js';
import { createSession } from '../src/auth/session.js';
import { generateToken, hashToken } from '../src/auth/token.js';
import { issueToken } from '../src/auth/verification.js';

const base = 'https://accounts.aidenjang.com';
const worth = 'https://worth.aidenjang.com';
const bindings = { ...env, APP_URL: base, COOKIE_DOMAIN: '.aidenjang.com', CORS_ORIGINS: worth };
const db = createDb(bindings);
const user = { id: 'one', email: 'ava@example.test', displayName: 'Ava', emailVerified: true };
let parent: Awaited<ReturnType<typeof createSession>>;
beforeEach(async () => {
  await db.insert(users).values(user);
  parent = await createSession(db, user.id);
});

async function browser(
  path: string,
  body?: unknown,
  origin = base,
  cookie = '__Host-accounts=' + parent.token,
) {
  const ctx = createExecutionContext();
  const response = await app.fetch(
    new Request(base + path, {
      headers: { cookie, 'content-type': 'application/json', ...(origin ? { origin } : {}) },
      ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
    }),
    bindings,
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return response;
}

type Client = 'worth' | 'bloomnote';
async function call(path: string, body: object, clientId: Client = 'worth') {
  const Service = clientId === 'worth' ? WorthSessions : BloomnoteSessions;
  const service = new Service(createExecutionContext(), bindings);
  return service.fetch(
    new Request('https://accounts.internal/' + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ clientId, ...body }),
    }),
  );
}

// RFC 7636 appendix B.
const codeVerifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
const codeChallenge = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM';
async function begin(client: Client = 'worth') {
  const redirectUri = 'https://' + client + '.aidenjang.com/auth/callback';
  const state = generateToken();
  const res = await call('begin', { redirectUri, state, codeChallenge }, client);
  expect(res.status).toBe(200);
  const { request } = await res.json<{ request: string }>();
  return { request, state, redirectUri };
}
const decision = (request: string) => ({ request, action: 'continue', accountId: user.id });
async function approve(client: Client = 'worth') {
  const { request, state, redirectUri } = await begin(client);
  const response = await browser('/auth/authorize', decision(request));
  expect(response.status).toBe(200);
  const target = new URL((await response.json<{ redirectTo: string }>()).redirectTo);
  expect(target.origin + target.pathname).toBe(redirectUri);
  expect(target.searchParams.get('state')).toBe(state);
  expect([...target.searchParams.keys()].sort()).toEqual(['code', 'state']);
  return { code: target.searchParams.get('code'), state, redirectUri, codeVerifier };
}
async function issue(client: Client = 'worth') {
  const res = await call('exchange', await approve(client), client);
  expect(res.status).toBe(200);
  return res.json<{ token: string; expiresAt: string }>();
}

it('takes client identity from the binding and accepts only the exact callback', async () => {
  const params = { redirectUri: worth + '/auth/callback', state: generateToken(), codeChallenge };
  expect((await call('begin', { ...params, clientId: 'bloomnote' })).status).toBe(403);
  for (const suffix of ['/', '?extra=1', '#fragment']) {
    expect(
      (await call('begin', { ...params, redirectUri: params.redirectUri + suffix })).status,
    ).toBe(400);
  }
  expect((await call('begin', { ...params, returnTo: '/private' })).status).toBe(400);
  expect(await db.select().from(appGrants)).toEqual([]);
  const publicResponse = await browser('/exchange', params);
  expect(publicResponse.headers.get('content-type') ?? '').not.toContain('application/json');
});

it('requires an explicit decision from Accounts with the displayed account', async () => {
  const { request } = await begin();
  const path = '/auth/authorize?request=' + request;
  const preview = await browser(path);
  expect(preview.headers.get('cache-control')).toContain('no-store');
  expect(await preview.json()).toEqual({
    origin: worth,
    clientId: 'worth',
    user: { id: user.id, email: user.email },
  });
  expect((await browser(path, undefined, worth)).status).toBe(403);
  expect((await browser('/auth/central/me', undefined, worth)).status).toBe(403);
  expect(
    (await browser('/auth/me', undefined, worth, 'platform_session=' + parent.legacyToken)).status,
  ).toBe(200);
  for (const origin of [worth, ''])
    expect((await browser('/auth/authorize', decision(request), origin)).status).toBe(403);
  expect(
    (
      await browser(
        '/auth/authorize',
        decision(request),
        base,
        'platform_session=' + parent.legacyToken,
      )
    ).status,
  ).toBe(401);
  expect(
    (await browser('/auth/authorize', { ...decision(request), accountId: 'other' })).status,
  ).toBe(409);
  const cancel = await browser('/auth/authorize', { ...decision(request), action: 'cancel' });
  const target = new URL((await cancel.json<{ redirectTo: string }>()).redirectTo);
  expect(target.searchParams.get('error')).toBe('access_denied');
  expect(target.searchParams.has('code')).toBe(false);
  expect((await browser('/auth/authorize', decision(request))).status).toBe(400);
});

it('binds the exchange to the same client, redirect, state and verifier and has one concurrent winner', async () => {
  const params = await approve();
  const [row] = await db.select().from(appGrants);
  expect(row?.codeId).toBe(await hashToken(params.code!));
  expect(row!.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(60000);
  for (const changes of [
    { state: generateToken() },
    { codeVerifier: generateToken() },
    { redirectUri: params.redirectUri + '/' },
  ]) {
    expect((await call('exchange', { ...params, ...changes })).status).toBe(400);
  }
  expect(
    (
      await call(
        'exchange',
        { ...params, redirectUri: 'https://bloomnote.aidenjang.com/auth/callback' },
        'bloomnote',
      )
    ).status,
  ).toBe(400);
  const results = await Promise.all([call('exchange', params), call('exchange', params)]);
  expect(results.map((x) => x.status).sort()).toEqual([200, 400]);
  const { token, expiresAt } = await results
    .find((x) => x.ok)!
    .json<{ token: string; expiresAt: string }>();
  expect(Date.parse(expiresAt)).toBe(Math.floor(parent.expiresAt.getTime() / 1000) * 1000);
  expect(await db.select().from(appSessions)).toMatchObject([
    { id: await hashToken(token), parentId: await hashToken(parent.token) },
  ]);
  expect(await db.select().from(appGrants)).toEqual([]);
  expect(await (await call('resolve', { token })).json()).toEqual({ user });
  expect((await browser('/auth/me', undefined, base, 'platform_session=' + token)).status).toBe(
    401,
  );
  expect(
    (await browser('/auth/central/me', undefined, base, '__Host-accounts=' + token)).status,
  ).toBe(401);
});

it('cancels pending browser flows on either side of a racing callback', async () => {
  const unapproved = await begin();
  const pending = await approve();
  const [res] = await Promise.all([
    call('exchange', pending),
    call('revoke', { pending: [codeChallenge] }),
  ]);
  if (res.ok) {
    const { token } = await res.json<{ token: string }>();
    expect((await call('resolve', { token })).status).toBe(401);
  } else expect(res.status).toBe(400);
  expect((await browser('/auth/authorize', decision(unapproved.request))).status).toBe(400);
});

it('rotates an existing child and cancels its outstanding codes on local logout', async () => {
  const old = await issue();
  const current = await issue();
  expect((await call('resolve', { token: old.token })).status).toBe(401);
  const pending = await approve();
  await call('revoke', { token: current.token });
  expect((await call('exchange', pending)).status).toBe(400);
  expect((await call('resolve', { token: current.token })).status).toBe(401);
});

it('keeps app logout local, then invalidates siblings and outstanding codes on Accounts logout', async () => {
  const first = await issue();
  const sibling = await issue('bloomnote');
  const pending = await approve();
  const own = { token: first.token };
  expect((await call('resolve', own, 'bloomnote')).status).toBe(401);
  await call('revoke', own, 'bloomnote');
  expect((await call('resolve', own)).status).toBe(200);
  expect((await call('revoke', own)).status).toBe(200);
  expect((await call('resolve', own)).status).toBe(401);
  expect((await browser('/auth/central/me')).status).toBe(200);
  expect((await call('resolve', { token: sibling.token }, 'bloomnote')).status).toBe(200);
  expect((await browser('/auth/logout', {})).status).toBe(200);
  expect((await call('resolve', { token: sibling.token }, 'bloomnote')).status).toBe(401);
  expect((await call('exchange', pending)).status).toBe(400);
});

it('rejects expired codes, child sessions and parents even before cleanup', async () => {
  const expired = await approve();
  await db.update(appGrants).set({ expiresAt: new Date(0) });
  expect((await call('exchange', expired)).status).toBe(400);
  const first = await issue();
  await db.update(appSessions).set({ expiresAt: new Date(0) });
  expect((await call('resolve', { token: first.token })).status).toBe(401);
  const second = await issue();
  const pending = await approve();
  await db.update(sessions).set({ expiresAt: new Date(0) });
  expect((await call('resolve', { token: second.token })).status).toBe(401);
  expect((await call('exchange', pending)).status).toBe(400);
});

it.each(['device', 'reset', 'delete'])(
  'propagates %s revocation to live app sessions',
  async (mode) => {
    const { token } = await issue();
    let response: Response;
    if (mode === 'device') {
      const other = await createSession(db, user.id);
      response = await browser(
        '/auth/sessions/revoke',
        { id: await hashToken(parent.token) },
        base,
        '__Host-accounts=' + other.token,
      );
    } else if (mode === 'reset') {
      response = await browser('/auth/reset-password', {
        token: await issueToken(db, user.id, 'reset'),
        newPassword: 'sunshine quiet ember horse',
      });
    } else response = await browser('/auth/delete-account', { confirm: user.email });
    expect(response.status).toBe(200);
    expect((await call('resolve', { token })).status).toBe(401);
    expect(await db.select().from(appSessions)).toEqual([]);
  },
);
