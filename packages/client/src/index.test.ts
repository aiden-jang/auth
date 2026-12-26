import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  getSessionUser,
  resolveSession,
  loginUrl,
  logoutUrl,
  signupUrl,
  siteFooterLinks,
  SITE_AUTHOR_URL,
} from './index.js';

const ACCOUNTS = 'https://accounts.aidenjang.com';

describe('auth-client URLs', () => {
  test('loginUrl carries an encoded return_to', () => {
    expect(loginUrl(ACCOUNTS, 'https://owewell.aidenjang.com/groups')).toBe(
      'https://accounts.aidenjang.com/login?return_to=https%3A%2F%2Fowewell.aidenjang.com%2Fgroups',
    );
  });

  test('signupUrl points at /signup with return_to (distinct from login)', () => {
    expect(signupUrl(ACCOUNTS, 'https://owewell.aidenjang.com/groups')).toBe(
      'https://accounts.aidenjang.com/signup?return_to=https%3A%2F%2Fowewell.aidenjang.com%2Fgroups',
    );
  });

  test('logoutUrl points at /logout with return_to', () => {
    expect(logoutUrl(ACCOUNTS, 'https://owewell.aidenjang.com')).toBe(
      'https://accounts.aidenjang.com/logout?return_to=https%3A%2F%2Fowewell.aidenjang.com',
    );
  });

  /*
   * A return_to with its own query is the normal case, not an edge one: apps send people to
   * /groups?invite=abc. Encoding the whole thing as one parameter is what stops `&invite=abc`
   * from arriving at the login page as a second parameter of its own.
   */
  test('a return_to carrying its own query and hash survives as one parameter', () => {
    const back = 'https://owewell.aidenjang.com/g?invite=abc&ref=sms#split';
    const parsed = new URL(loginUrl(ACCOUNTS, back));
    expect(parsed.searchParams.get('return_to')).toBe(back);
    expect([...parsed.searchParams.keys()]).toEqual(['return_to']);
  });
});

describe('the shared footer', () => {
  test('credits the author off-site and keeps the legal pages on the account app', () => {
    expect(siteFooterLinks(ACCOUNTS)).toEqual([
      { label: 'made by aiden jang', href: SITE_AUTHOR_URL, external: true },
      { label: 'privacy', href: 'https://accounts.aidenjang.com/privacy' },
      { label: 'terms', href: 'https://accounts.aidenjang.com/terms' },
    ]);
  });

  // Only the off-site link is external: apps render that one with rel=noreferrer.
  test('marks exactly the off-site link external', () => {
    const external = siteFooterLinks(ACCOUNTS).filter((l) => l.external);
    expect(external.map((l) => l.label)).toEqual(['made by aiden jang']);
  });

  test('follows the base url so a dev build points at its local account app', () => {
    expect(siteFooterLinks('http://localhost:8787').map((l) => l.href)).toEqual([
      SITE_AUTHOR_URL,
      'http://localhost:8787/privacy',
      'http://localhost:8787/terms',
    ]);
  });
});

function request(cookie?: string): Request {
  return new Request(
    'https://owewell.aidenjang.com/api/groups',
    cookie ? { headers: { cookie } } : undefined,
  );
}

/** Record every fetch the client makes, and reply with whatever the test asks for. */
function stubFetch(reply: () => Response): { calls: { url: string; cookie: string | null }[] } {
  const calls: { url: string; cookie: string | null }[] = [];
  vi.stubGlobal('fetch', async (input: URL | string, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    calls.push({ url: String(input), cookie: headers.get('cookie') });
    return reply();
  });
  return { calls };
}

const ME = { id: 'u_1', email: 'a@b.com', displayName: 'Aiden', emailVerified: true };

afterEach(() => vi.unstubAllGlobals());

describe('resolving the session', () => {
  test('returns the user the account service vouches for', async () => {
    stubFetch(() => Response.json({ user: ME, sudoUntil: null }));
    expect(await getSessionUser(request('platform_session=tok'), ACCOUNTS)).toEqual(ME);
  });

  test('asks the account service, forwarding only its own credential', async () => {
    const { calls } = stubFetch(() => Response.json({ user: ME }));
    await getSessionUser(request('platform_session=tok; other=x'), ACCOUNTS);
    expect(calls).toEqual([
      { url: 'https://accounts.aidenjang.com/auth/me', cookie: 'platform_session=tok' },
    ]);
  });

  /* No cookie cannot be a session, so spending a subrequest on it would be pure latency. */
  test('answers a cookieless request without calling out at all', async () => {
    const { calls } = stubFetch(() => Response.json({ user: ME }));
    expect(await getSessionUser(request(), ACCOUNTS)).toBeNull();
    expect(calls).toEqual([]);
  });

  test('reports a rejected session as signed out', async () => {
    stubFetch(() => Response.json({ error: 'UNAUTHENTICATED' }, { status: 401 }));
    expect(await getSessionUser(request('platform_session=stale'), ACCOUNTS)).toBeNull();
  });

  /*
   * The status decides, never the body. Bodies on a refusal are not trustworthy input: a cached
   * error page or an edge that echoes the request could carry anything, and reading a user out of
   * one would sign somebody in on a response that said no.
   */
  test.each([401, 403, 500, 503])('does not read a user out of a %i', async (status) => {
    stubFetch(() => Response.json({ user: ME }, { status }));
    expect(await getSessionUser(request('platform_session=tok'), ACCOUNTS)).toBeNull();
  });

  /*
   * /auth/me answers 200 with no user on paths that have a session but no account behind it.
   * Reading `user` off that must not hand back undefined as though it were a person.
   */
  test('reports a 200 with no user as signed out', async () => {
    stubFetch(() => Response.json({ sudoUntil: null }));
    expect(await getSessionUser(request('platform_session=tok'), ACCOUNTS)).toBeNull();
  });

  /*
   * The wire carries hasPassword and hasGoogle too, which the account page needs and nobody else
   * does. Apps must keep working when /auth/me grows a field, so this is a floor, not an equality.
   */
  test('ignores fields it does not model, so the service can grow', async () => {
    stubFetch(() => Response.json({ user: { ...ME, hasPassword: true, hasGoogle: false } }));
    const user = await getSessionUser(request('platform_session=tok'), ACCOUNTS);
    expect(user).toMatchObject(ME);
  });

  // Absolute, so a base url with a path still resolves to the service root.
  test('always hits /auth/me at the origin, whatever path the base url carries', async () => {
    const { calls } = stubFetch(() => Response.json({ user: ME }));
    await getSessionUser(request('platform_session=tok'), 'https://accounts.aidenjang.com/api/v2');
    expect(calls[0]?.url).toBe('https://accounts.aidenjang.com/auth/me');
  });
});

describe('resolving the session with an outage kept separate', () => {
  test('tags legacy lookups with only the fixed client and SDK version', async () => {
    const seen: Headers[] = [];
    vi.stubGlobal('fetch', async (_url: URL, init: RequestInit) => {
      seen.push(new Headers(init.headers));
      return Response.json({ user: ME });
    });
    const legacy = request('platform_session=tok');
    await resolveSession(legacy, ACCOUNTS, 'worth');
    await resolveSession(legacy, ACCOUNTS, 'private-link' as 'worth');
    await resolveSession(legacy, ACCOUNTS);
    expect(seen.map((h) => h.get('X-Accounts-Client'))).toEqual(['worth/0.3.0', null, null]);
  });

  test('vouches for a user the account service confirms', async () => {
    stubFetch(() => Response.json({ user: ME, sudoUntil: null }));
    expect(await resolveSession(request('platform_session=tok'), ACCOUNTS)).toEqual({
      state: 'signed-in',
      user: ME,
    });
  });

  test.each(['unrelated=abc', 'platform_session=a; platform_session=b'])(
    'never forwards ambiguous or unrelated cookies %s',
    async (cookie) => {
      const { calls } = stubFetch(() => Response.json({ user: ME }));
      expect(await resolveSession(request(cookie), ACCOUNTS)).toEqual({ state: 'signed-out' });
      expect(await getSessionUser(request(cookie), ACCOUNTS)).toBeNull();
      expect(calls).toEqual([]);
    },
  );

  test('asks /auth/me with the cookie forwarded, exactly once', async () => {
    const { calls } = stubFetch(() => Response.json({ user: ME }));
    await resolveSession(request('platform_session=tok'), ACCOUNTS);
    expect(calls).toEqual([
      { url: 'https://accounts.aidenjang.com/auth/me', cookie: 'platform_session=tok' },
    ]);
  });

  test('answers a cookieless request as signed out without calling out', async () => {
    const { calls } = stubFetch(() => Response.json({ user: ME }));
    expect(await resolveSession(request(), ACCOUNTS)).toEqual({ state: 'signed-out' });
    expect(calls).toEqual([]);
  });

  // A service that answered is evidence. Only its refusal means signed out.
  test.each([401, 403])('treats a %i as a real sign-out', async (status) => {
    stubFetch(() => Response.json({ error: 'UNAUTHENTICATED' }, { status }));
    expect(await resolveSession(request('platform_session=stale'), ACCOUNTS)).toEqual({
      state: 'signed-out',
    });
  });

  test('treats a 200 carrying no user as a real sign-out', async () => {
    stubFetch(() => Response.json({ sudoUntil: null }));
    expect(await resolveSession(request('platform_session=tok'), ACCOUNTS)).toEqual({
      state: 'signed-out',
    });
  });

  /*
   * 500 and 503 are the shapes the real incidents took. 429 is a rate limit the caller tripped,
   * and 404 is a misconfigured base URL: none of the four say anything about this person.
   */
  test.each([429, 404, 500, 502, 503])('cannot vouch either way on a %i', async (status) => {
    stubFetch(() => Response.json({ error: 'boom' }, { status }));
    expect(await resolveSession(request('platform_session=tok'), ACCOUNTS)).toEqual({
      state: 'unavailable',
    });
  });

  test('reports an unreachable service as unavailable rather than throwing', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('network error');
    });
    expect(await resolveSession(request('platform_session=tok'), ACCOUNTS)).toEqual({
      state: 'unavailable',
    });
  });

  /* An edge interstitial answers 200 with HTML. Parsing that must not throw into the app. */
  test('reports a 200 that is not JSON as unavailable', async () => {
    stubFetch(() => new Response('<html>error</html>', { status: 200 }));
    expect(await resolveSession(request('platform_session=tok'), ACCOUNTS)).toEqual({
      state: 'unavailable',
    });
  });

  /*
   * The reason this function exists. Both incidents in stepUp.ts looked like this on the wire,
   * and getSessionUser reports them as a sign-out for every app on the platform.
   */
  test('parts ways with getSessionUser on the failure that caused this', async () => {
    stubFetch(() => Response.json({ error: 'boom' }, { status: 500 }));
    expect(await getSessionUser(request('platform_session=tok'), ACCOUNTS)).toBeNull();
    stubFetch(() => Response.json({ error: 'boom' }, { status: 500 }));
    expect(await resolveSession(request('platform_session=tok'), ACCOUNTS)).toEqual({
      state: 'unavailable',
    });
  });
});
