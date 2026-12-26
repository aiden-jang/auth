import { test, expect } from '@playwright/test';

const accounts = 'https://accounts.aidenjang.com';
const worth = 'https://worth.aidenjang.com';
const bloom = 'https://bloomnote.aidenjang.com';

test('keeps browser credentials on their own HTTPS hosts and honors both logout scopes', async ({
  page,
  context,
  request,
}) => {
  // Keep the browser's normal HTTPS cookie jar. All traffic, including redirects, stays local.
  await context.setOffline(true);
  const leaks: string[] = [];
  const publicSites = [
    'https://aidenjang.com',
    'https://www.aidenjang.com',
    'https://wherever.aidenjang.com',
    'https://iguess.aidenjang.com',
    'https://meanwhile.aidenjang.com',
  ];
  await context.route('**/*', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const headers = await req.allHeaders();
    // WebKit can hide HttpOnly cookies from intercepted request headers.
    const cookie =
      headers.cookie ??
      (await context.cookies(url.href)).map((c) => c.name + '=' + c.value).join('; ');
    if (publicSites.includes(url.origin))
      return route.fulfill({
        contentType: 'text/html',
        body: cookie ? 'received cookie' : 'public',
      });
    if (![accounts, worth, bloom].includes(url.origin)) return route.abort();
    if (
      url.origin === accounts &&
      [url.href, headers.referer, req.postData()].some((x) => x?.includes('private-marker'))
    )
      leaks.push(url.pathname);
    const host = url.hostname.split('.')[0];
    const response = await request.fetch(
      'http://localhost:34100/__fixture/' + host + url.pathname + url.search,
      {
        headers: { ...headers, host: 'localhost:34100', cookie },
        method: req.method(),
        data: req.postDataBuffer() ?? undefined,
        maxRedirects: 0,
      },
    );
    for (const header of response.headersArray()) {
      if (
        header.name.toLowerCase() === 'set-cookie' &&
        /^__Host-(accounts|worth-session|bloomnote-session)=[^;]/.test(header.value)
      ) {
        expect(header.value.toLowerCase().includes('samesite=lax')).toBe(true);
        expect(header.value.toLowerCase().includes('domain=')).toBe(false);
      }
    }
    // Playwright routes intercept only the first request in an HTTP redirect chain.
    // Check the real callback response, then navigate afresh so the next hop stays local.
    if (url.pathname === '/auth/callback') {
      expect(response.status()).toBe(303);
      expect(response.headers()['cache-control']).toContain('no-store');
      expect(response.headers()['referrer-policy']).toBe('no-referrer');
      const target = url.origin + '/private?key=private-marker#local';
      expect(response.headers().location).toBe(target);
      return route.fulfill({
        response,
        status: 200,
        contentType: 'text/html',
        body: '<script>location.replace(' + JSON.stringify(target) + ')</script>',
      });
    }
    await route.fulfill({ response });
  });
  await page.goto(accounts + '/login');
  const email = 'session-' + Date.now() + '@test.dev';
  expect(
    await page.evaluate(
      async (email) =>
        (
          await fetch('/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email,
              password: 'violet journal oak wander',
              displayName: 'Browser',
            }),
          })
        ).status,
      email,
    ),
  ).toBe(201);
  const hostCookies = async (origin: string) =>
    (await context.cookies(origin))
      .filter((c) => c.name.startsWith('__Host-') && !c.name.startsWith('__Host-webauthn_'))
      .map((c) => ({
        name: c.name,
        domain: c.domain,
        path: c.path,
        secure: c.secure,
        httpOnly: c.httpOnly,
      }));
  const checkCookie = async (origin: string, name: string) =>
    expect(await hostCookies(origin)).toEqual([
      {
        name: '__Host-' + name,
        domain: new URL(origin).hostname,
        path: '/',
        secure: true,
        httpOnly: true,
      },
    ]);
  await checkCookie(accounts, 'accounts');
  for (const host of [
    'https://mrrp.aidenjang.com',
    'https://owewell.aidenjang.com',
    worth,
    bloom,
  ]) {
    expect((await context.cookies(host)).map((c) => c.name)).toEqual([]);
  }
  const signIn = async (origin: string) => {
    const url = origin + '/private?key=private-marker#local';
    await page.goto(url);
    await expect(page.locator('body')).toHaveText('signed-out');
    await page.evaluate(async () => {
      const res = await fetch('/auth/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        referrerPolicy: 'origin',
        body: JSON.stringify({ returnTo: location.pathname + location.search + location.hash }),
      });
      const result = await res.json();
      if (!res.ok) throw Error(result.error);
      location.assign('https://accounts.aidenjang.com/authorize?request=' + result.request);
    });
    await expect(page.getByRole('button', { name: /Continue as/ })).toBeVisible();
    await page.getByRole('button', { name: /Continue as/ }).click();
    await expect(page).toHaveURL(url);
    await expect(page.locator('body')).toHaveText('signed-in');
  };
  for (const site of publicSites) {
    await page.goto(site);
    await expect(page.locator('body')).toHaveText('public');
  }
  await signIn(worth);
  await signIn(bloom);
  await checkCookie(accounts, 'accounts');
  await checkCookie(worth, 'worth-session');
  await checkCookie(bloom, 'bloomnote-session');
  expect(leaks).toEqual([]);
  expect(
    await page.evaluate(
      async () =>
        (await fetch('/auth/logout', { method: 'POST', referrerPolicy: 'origin' })).status,
    ),
  ).toBe(200);
  await page.reload();
  await expect(page.locator('body')).toHaveText('signed-out');
  expect(await hostCookies(bloom)).toEqual([]);
  await page.goto(worth);
  await expect(page.locator('body')).toHaveText('signed-in');
  await page.goto(accounts + '/logout');
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.waitForURL(accounts + '/login');
  await expect.poll(() => hostCookies(accounts)).toEqual([]);
  await checkCookie(worth, 'worth-session');
  await page.goto(worth);
  await expect(page.locator('body')).toHaveText('signed-out');
});
