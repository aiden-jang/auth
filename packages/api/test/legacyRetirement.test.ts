import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test';
import { expect, it, vi } from 'vitest';
import { createSession } from '../src/auth/session.js';
import { createDb } from '../src/db/client.js';
import { sessions, users } from '../src/db/schema.js';
import app from '../src/index.js';

const origin = 'https://accounts.aidenjang.com';
const db = createDb(env);
const events = vi.fn();

async function lookup(path: string, mode: string, cookie: string, tag = '') {
  const ctx = createExecutionContext();
  const result = await app.fetch(
    new Request(origin + path, { headers: { cookie, 'X-Accounts-Client': tag } }),
    {
      ...env,
      APP_URL: origin,
      COOKIE_DOMAIN: '.aidenjang.com',
      LEGACY_SESSIONS: mode,
      EVENTS: { writeDataPoint: events },
    },
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return result;
}
async function seed() {
  await db.insert(users).values({ id: 'sample', displayName: 'Sam', email: 'sam@example.test' });
  return createSession(db, 'sample');
}
it('counts only allowlisted SDK identities without retaining request data', async () => {
  const { legacyToken } = await seed();
  events.mockClear();
  for (const tag of ['worth/0.3.0', 'mrrp/0.3.0?room=private', 'unknown/0.3.0', '']) {
    const res = await lookup('/auth/me', 'dual', 'platform_session=' + legacyToken, tag);
    expect(res.status).toBe(200);
  }
  expect(events.mock.calls.map(([data]) => data.blobs)).toEqual([
    ['auth', 'legacy_lookup', 'worth', '0.3.0'],
    ...Array(3).fill(['auth', 'legacy_lookup', 'unknown', 'unknown']),
  ]);
});
it('refuses residual credentials and expires the domain cookie without losing the central session', async () => {
  const prior = await seed();
  const cookies = '__Host-accounts=' + prior.token + '; platform_session=' + prior.legacyToken;
  for (const mode of ['retired', 'typo']) {
    const res = await lookup('/auth/me', mode, cookies);
    expect(res.status).toBe(410);
    expect(res.headers.get('cache-control')).toContain('no-store');
    const central = await lookup('/auth/central/me', mode, cookies);
    expect(central.status).toBe(200);
    const cleared = central.headers.getSetCookie();
    expect(cleared).toHaveLength(1);
    for (const attr of ['platform_session=;', 'Max-Age=0', 'Domain=.aidenjang.com', 'Path=/'])
      expect(cleared[0]).toContain(attr);
  }
});
it('creates no alias for a new user after retirement', async () => {
  const ctx = createExecutionContext();
  const res = await app.fetch(
    new Request(origin + '/auth/register', {
      method: 'POST',
      headers: { origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'newuser@example.test',
        password: 'frozen lake quiet forest',
        displayName: 'New User',
      }),
    }),
    { ...env, APP_URL: origin, COOKIE_DOMAIN: '.aidenjang.com', LEGACY_SESSIONS: 'retired' },
    ctx,
  );
  await waitOnExecutionContext(ctx);
  expect(res.status).toBe(201);
  const headers = res.headers.getSetCookie();
  expect(headers).toHaveLength(1);
  expect(headers[0]?.startsWith('__Host-accounts=')).toBe(true);
  expect(headers[0]).not.toContain('Domain=');
  expect(await db.select({ legacyId: sessions.legacyId }).from(sessions)).toEqual([
    { legacyId: null },
  ]);
});
