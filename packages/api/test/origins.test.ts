import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test';
import { expect, it } from 'vitest';
import app from '../src/index.js';

async function request(origin: string | undefined, corsOrigins?: string): Promise<Response> {
  const ctx = createExecutionContext();
  const response = await app.fetch(
    new Request('https://accounts.test/auth/logout', {
      method: 'POST',
      headers: origin ? { Origin: origin } : {},
    }),
    {
      ...env,
      APP_URL: 'https://accounts.test',
      ...(corsOrigins ? { CORS_ORIGINS: corsOrigins } : {}),
    },
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return response;
}

it('fails closed for unapproved browser origins when the app allowlist is absent', async () => {
  const response = await request('https://untrusted.test');
  expect(response.status).toBe(403);
  expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
  expect(response.headers.get('Set-Cookie')).toBeNull();
});
it('allows writes from Accounts and server callers but not a CORS reader', async () => {
  expect((await request('https://accounts.test')).status).toBe(200);
  expect((await request('https://owewell.test', 'https://owewell.test')).status).toBe(403);
  expect((await request(undefined)).status).toBe(200);
});
it('does not widen the allowlist to lookalike domains or opaque origins', async () => {
  for (const origin of ['https://owewell.test.evil.test', 'null']) {
    expect((await request(origin, 'https://owewell.test')).status).toBe(403);
  }
});

it('accepts the built Accounts origin locally and keeps unrelated loopback ports out', async () => {
  for (const [served, origin, status] of [
    ['http://localhost:34100', 'http://localhost:34100', 200],
    ['http://localhost', 'http://localhost', 200],
    ['http://localhost', 'http://localhost:34110', 200],
    ['http://localhost', 'http://localhost:34300', 403],
    ['http://localhost:34300', 'http://localhost:34300', 403],
  ] as const) {
    const ctx = createExecutionContext();
    const response = await app.fetch(
      new Request(served + '/auth/logout', {
        method: 'POST',
        headers: { Origin: origin },
      }),
      { ...env, APP_URL: 'http://localhost:34110' },
      ctx,
    );
    await waitOnExecutionContext(ctx);
    expect(response.status).toBe(status);
    if (status === 200) expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin);
  }
  expect((await request('http://localhost:34100')).status).toBe(403);
});
