import { calculatePKCECodeChallenge } from 'oauth4webapi';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppSession, startAppSignIn } from './app-session.js';

const appOrigin = 'https://worth.example.test';
const accountsOrigin = 'https://accounts.example.test';
const config = { appOrigin, accountsOrigin, clientId: 'worth' };
const redirectUri = appOrigin + '/auth/callback';
const path = '/vault?secret=private#local-key';
const session = '__Host-worth-session';
const token = 's'.repeat(43);
const own = session + '=' + token;
const other = 'platform_session=legacy; __Host-mrrp-session=' + 'm'.repeat(43);
const user = { id: 'abc', email: 'a@example.test', displayName: 'A', emailVerified: false };
const handle = 'r'.repeat(43);
const code = 'c'.repeat(43);
const post = (route: string, cookie = '', body?: string | URLSearchParams) =>
  new Request(appOrigin + route, {
    method: 'POST',
    headers: {
      origin: appOrigin,
      cookie,
      ...(typeof body === 'string' && { 'content-type': 'application/json' }),
    },
    body: body ?? null,
  });
const read = (cookie: string) => new Request(appOrigin + '/', { headers: { cookie } });
const callback = (cookie: string, state: string, result = 'code=' + code) =>
  new Request(redirectUri + '?state=' + state + '&' + result, { headers: { cookie } });
const loginCookie = (state: string) => '__Host-worth-login-' + state;

function fixture() {
  const fields: Record<string, string>[] = [];
  const fetch = vi.fn(async (request: Request) => {
    fields.push((await request.json()) as Record<string, string>);
    switch (request.url) {
      case 'https://accounts.internal/begin':
        return Response.json({ request: handle });
      case 'https://accounts.internal/exchange':
        return Response.json({ token, expiresAt: new Date(Date.now() + 60000).toISOString() });
      case 'https://accounts.internal/resolve':
        return Response.json({ user: { ...user, hasPassword: true }, token });
      case 'https://accounts.internal/revoke':
        return Response.json({ ok: true });
      default:
        return new Response(null, { status: 404 });
    }
  });
  const adapter = createAppSession({ ...config, service: { fetch } });
  async function begin(cookies = '') {
    const response = await adapter.start(
      post('/auth/start', cookies, new URLSearchParams({ returnTo: path })),
    );
    const state = fields.at(-1)?.state ?? '';
    const value = response.headers.get('set-cookie')?.split(';')[0] ?? '';
    return { response, state, value };
  }
  return { ...adapter, fetch, fields, begin };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('starting app sign-in', () => {
  it('posts the full browser location to the local app and navigates with just a handle', async () => {
    const app = fixture();
    const link = { click: vi.fn() };
    const send = vi.fn(async (url: string, init: RequestInit) => {
      const req = new Request(url, init);
      req.headers.set('origin', appOrigin);
      return app.start(req);
    });
    vi.stubGlobal('window', {
      location: {
        origin: appOrigin,
        pathname: '/vault',
        search: '?secret=private',
        hash: '#local-key',
      },
    });
    vi.stubGlobal('document', { createElement: () => link });
    vi.stubGlobal('fetch', send);
    await startAppSignIn(accountsOrigin);
    expect(send).toHaveBeenCalledWith(
      appOrigin + '/auth/start',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ returnTo: path }),
        redirect: 'error',
      }),
    );
    expect(link).toMatchObject({
      href: accountsOrigin + '/authorize?request=' + handle,
      rel: 'noreferrer',
      target: '_self',
    });
    expect(link.click).toHaveBeenCalledOnce();
    send.mockResolvedValueOnce(Response.json({ request: handle + '&other=bad' }));
    await expect(startAppSignIn(accountsOrigin)).rejects.toThrow('Cannot start');
    expect(link.click).toHaveBeenCalledOnce();
    await expect(startAppSignIn(accountsOrigin, '//other.test')).rejects.toThrow(TypeError);
    await startAppSignIn(accountsOrigin, '/saved#draft');
    expect(send).toHaveBeenLastCalledWith(
      appOrigin + '/auth/start',
      expect.objectContaining({ body: JSON.stringify({ returnTo: '/saved#draft' }) }),
    );
  });

  it.each([
    { appOrigin: 'http://app.example.test' },
    { accountsOrigin: accountsOrigin + '/' },
    { appOrigin: accountsOrigin + ':123' },
    { clientId: 'foo;bar' },
    { timeoutMs: 0 },
  ])('rejects invalid config %j', (overrides) => {
    expect(() =>
      createAppSession({ ...config, ...overrides, service: { fetch: vi.fn() } }),
    ).toThrow(TypeError);
  });

  it('checks the host, exact endpoint, method and same-origin POST', async () => {
    const app = fixture();
    for (const key of ['start', 'logout'] as const) {
      const route = '/auth/' + key;
      const url = appOrigin + route;
      expect((await app[key](new Request(url))).status).toBe(405);
      expect((await app[key](post(route + '?x'))).status).toBe(400);
      expect((await app[key](post(route + '/'))).status).toBe(400);
      for (const origin of [undefined, 'null', accountsOrigin]) {
        const headers = new Headers();
        if (origin) headers.set('Origin', origin);
        expect((await app[key](new Request(url, { method: 'POST', headers }))).status).toBe(403);
      }
    }
    expect((await app.callback(post('/auth/callback'))).status).toBe(405);
    expect((await app.callback(new Request(accountsOrigin + '/auth/callback'))).status).toBe(400);
    expect(app.fetch).not.toHaveBeenCalled();
  });

  it('keeps destinations local and rejects malformed and oversized paths', async () => {
    const app = fixture();
    for (const returnTo of [
      '//evil.example.test',
      'https://evil.example.test',
      '/%2e%2e//evil',
      '/\\evil',
      '/x\n',
      '/auth/callback?code=1',
      '/' + 'x'.repeat(2500),
      null,
    ]) {
      expect((await app.start(post('/auth/start', '', JSON.stringify({ returnTo })))).status).toBe(
        400,
      );
    }
    expect(
      (await app.start(post('/auth/start', '', new URLSearchParams('returnTo=/&returnTo=/b'))))
        .status,
    ).toBe(400);
    expect((await app.start(post('/auth/start', '', '{'))).status).toBe(400);
    expect(
      (await app.start(post('/auth/start', '', JSON.stringify({ x: 'x'.repeat(16384) })))).status,
    ).toBe(400);
    expect(app.fetch).not.toHaveBeenCalled();
  });

  it('does not redirect to Accounts on a failed or malformed begin', async () => {
    const app = fixture();
    for (const [body, status] of [
      [{ error: 'INVALID_CLIENT' }, 403],
      [{ request: handle + '&next=/' }, 200],
    ] as const) {
      app.fetch.mockResolvedValueOnce(Response.json(body, { status }));
      const result = await app.start(post('/auth/start'));
      expect(result.status).toBe(status === 403 ? 403 : 503);
      expect(result.headers.has('location')).toBe(false);
      expect(result.headers.has('set-cookie')).toBe(false);
    }
  });
});

describe('app callback', () => {
  it('only sends the opaque handle to Accounts in the browser, then consumes the matched PKCE flow', async () => {
    const app = fixture();
    const { response, state, value } = await app.begin(other);
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe(accountsOrigin + '/authorize?request=' + handle);
    expect(state).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(value.startsWith(loginCookie(state) + '=')).toBe(true);
    expect(response.headers.get('set-cookie')).toContain(
      '; Max-Age=600; Path=/; Secure; HttpOnly; SameSite=Lax',
    );
    const result = await app.callback(callback(value + '; ' + other, state));
    expect(result.status).toBe(303);
    expect(result.headers.get('location')).toBe(appOrigin + path);
    const cookies = result.headers.getSetCookie();
    expect(cookies).toEqual([
      expect.stringContaining(own + '; Expires='),
      expect.stringContaining(loginCookie(state) + '=; Max-Age=0'),
    ]);
    for (const item of cookies) {
      expect(item).toContain('; Path=/; Secure; HttpOnly; SameSite=Lax');
      expect(item).not.toMatch(/domain=/i);
    }
    const verifier = app.fields[1]?.codeVerifier ?? '';
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(app.fields).toEqual([
      {
        clientId: 'worth',
        redirectUri,
        state,
        codeChallenge: await calculatePKCECodeChallenge(verifier),
      },
      { clientId: 'worth', redirectUri, state, code, codeVerifier: verifier },
    ]);
    for (const [req] of app.fetch.mock.calls) {
      expect(req.method).toBe('POST');
      expect(req.redirect).toBe('manual');
      expect(req.headers.get('content-type')).toBe('application/json');
      expect(req.headers.has('cookie')).toBe(false);
      expect(req.headers.has('origin')).toBe(false);
    }
    for (const res of [result, response]) {
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    }
  });

  it('supports independent tabs, including a cancellation and an accepted second flow', async () => {
    const app = fixture();
    const a = await app.begin(own);
    const b = await app.begin(own);
    expect(a.state).not.toBe(b.state);
    const both = [a.value, b.value, own].join('; ');
    const canceled = await app.callback(callback(both, a.state, 'error=access_denied'));
    expect(canceled.headers.get('location')).toBe(appOrigin + path);
    expect(canceled.headers.getSetCookie()).toEqual([
      expect.stringContaining(loginCookie(a.state) + '=; Max-Age=0'),
    ]);
    expect((await app.callback(callback(both, b.state))).status).toBe(303);
    expect(app.fetch).toHaveBeenCalledTimes(3);
  });

  it('rejects mismatches, ambiguous parameters, expired cookies, changed sessions and unsafe return paths before exchange', async () => {
    const app = fixture();
    const { state, value } = await app.begin();
    const wrong = 'z'.repeat(43);
    const unsafe = value.slice(0, value.lastIndexOf('.') + 1) + btoa('//evil');
    for (const request of [
      callback('', state),
      callback(value, wrong),
      callback(value.replace(state, wrong), wrong),
      callback(value.replace(state, wrong), wrong, 'error=access_denied'),
      callback(value + '; ' + value, state),
      callback(unsafe, state),
      callback(value, state, 'code=short'),
      callback(value, state, 'code=' + code + '&code=' + code),
      callback(value, state, 'code=' + code + '&state=' + state),
      callback(value, state, 'error=not_allowed'),
      callback(value, state, 'error=access_denied&code=' + code),
    ]) {
      const response = await app.callback(request);
      expect(response.status).toBe(400);
      expect(response.headers.has('location')).toBe(false);
    }
    const changed = await app.callback(callback(value + '; ' + own, state));
    expect(changed.status).toBe(400);
    expect(changed.headers.get('set-cookie')).toContain(loginCookie(state) + '=; Max-Age=0');
    vi.useFakeTimers();
    vi.advanceTimersByTime(600001);
    expect((await app.callback(callback(value, state))).status).toBe(400);
    expect(app.fetch).toHaveBeenCalledOnce();
  });

  it('clears the transaction without setting a session for failed, replayed or malformed exchanges', async () => {
    const app = fixture();
    const { state, value } = await app.begin();
    for (const response of [
      Response.json({ error: 'INVALID_GRANT' }, { status: 400 }),
      Response.json({ token, expiresAt: new Date(0).toISOString() }),
      Response.json({ token: 'bad', expiresAt: new Date(Date.now() + 60000).toISOString() }),
      Response.json({ token, expiresAt: new Date(Date.now() + 31 * 86400000).toISOString() }),
    ]) {
      app.fetch.mockResolvedValueOnce(response);
      const result = await app.callback(callback(value, state));
      expect(result.status).toBe(response.status === 400 ? 400 : 503);
      expect(result.headers.getSetCookie()).toEqual([
        expect.stringContaining(loginCookie(state) + '=; Max-Age=0'),
      ]);
      expect(result.headers.has('location')).toBe(false);
    }
  });
});

describe('app session lifecycle', () => {
  it('resolves only its own credential on every request, with no fallback or cached user', async () => {
    const app = fixture();
    expect(await app.resolve(read(other))).toEqual({ state: 'signed-out' });
    expect(await app.resolve(read(own + '; ' + own))).toMatchObject({ state: 'unavailable' });
    expect(await app.resolve(read(session + '=bad'))).toMatchObject({ state: 'unavailable' });
    expect(await app.resolve(new Request(accountsOrigin, { headers: { cookie: own } }))).toEqual({
      state: 'unavailable',
      reason: 'invalid-client',
    });
    expect(app.fetch).not.toHaveBeenCalled();
    expect(await app.resolve(read(own + '; ' + other))).toEqual({ state: 'signed-in', user });
    expect(app.fields).toEqual([{ clientId: 'worth', token }]);
    app.fetch.mockResolvedValueOnce(Response.json({ error: 'INVALID_SESSION' }, { status: 401 }));
    expect(await app.resolve(read(own))).toEqual({ state: 'signed-out' });
    expect(app.fetch).toHaveBeenCalledTimes(2);
  });

  it('separates misconfiguration and unavailability from definitive rejection', async () => {
    const app = fixture();
    app.fetch.mockResolvedValueOnce(Response.json({ error: 'INVALID_CLIENT' }, { status: 403 }));
    expect(await app.resolve(read(own))).toEqual({
      state: 'unavailable',
      reason: 'invalid-client',
    });
    for (const response of [
      new Response('<html>', { status: 500 }),
      Response.json({ error: 'unknown' }, { status: 401 }),
      Response.json({ error: 'INVALID_SESSION' }, { status: 503 }),
      Response.json({ user: { ...user, emailVerified: 'yes' } }),
      Response.json({ user, error: 'UNAVAILABLE' }),
      Response.json({ user }, { status: 429 }),
    ]) {
      app.fetch.mockResolvedValueOnce(response);
      expect(await app.resolve(read(own))).toEqual({ state: 'unavailable', reason: 'unavailable' });
    }
    app.fetch.mockRejectedValueOnce(new Error('offline'));
    expect(await app.resolve(read(own))).toEqual({ state: 'unavailable', reason: 'unavailable' });
  });

  it('times out even if a service does not observe its abort signal', async () => {
    vi.useFakeTimers();
    const app = fixture();
    app.fetch.mockImplementationOnce(() => new Promise<Response>(() => {}));
    const result = app.resolve(read(own));
    await vi.advanceTimersByTimeAsync(5000);
    expect(await result).toEqual({ state: 'unavailable', reason: 'unavailable' });
    expect(app.fetch.mock.calls[0]?.[0].signal.aborted).toBe(true);
  });

  it('revokes just the app session and clears its pending sign-ins, including when already signed out', async () => {
    const app = fixture();
    const { state, value } = await app.begin();
    const result = await app.logout(post('/auth/logout', [other, own, value].join('; ')));
    expect(result.status).toBe(200);
    expect(app.fields[1]).toEqual({
      clientId: 'worth',
      token,
      pending: [app.fields[0]?.codeChallenge],
    });
    expect(result.headers.getSetCookie()).toEqual([
      expect.stringContaining(session + '=; Max-Age=0'),
      expect.stringContaining(loginCookie(state) + '=; Max-Age=0'),
    ]);
    expect((await app.logout(post('/auth/logout', other))).status).toBe(200);
    expect(app.fetch).toHaveBeenCalledTimes(2);
  });

  it('cancels pending grants even without a session and ignores damaged flow cookies', async () => {
    const app = fixture();
    const { value } = await app.begin();
    const damaged = loginCookie('z'.repeat(43)) + '=broken';
    const cookies = value + '; ' + damaged;
    app.fetch.mockResolvedValueOnce(Response.json({ error: 'INVALID_SESSION' }, { status: 401 }));
    const failed = await app.logout(post('/auth/logout', cookies));
    expect(failed.status).toBe(503);
    expect(failed.headers.has('set-cookie')).toBe(false);
    const result = await app.logout(post('/auth/logout', cookies));
    expect(result.status).toBe(200);
    expect(result.headers.getSetCookie()).toHaveLength(3);
    expect(app.fields[1]).toEqual({ clientId: 'worth', pending: [app.fields[0]?.codeChallenge] });
  });

  it('does not report success or lose the revocation credential during an outage', async () => {
    const app = fixture();
    app.fetch.mockRejectedValueOnce(new Error('offline'));
    const result = await app.logout(post('/auth/logout', own));
    expect(result.status).toBe(503);
    expect(result.headers.has('set-cookie')).toBe(false);
    expect((await app.logout(post('/auth/logout', own))).status).toBe(200);
    expect(app.fields[0]).toEqual({ clientId: 'worth', token });
  });
});
