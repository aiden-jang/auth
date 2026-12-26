import { expect, test, type Page } from './fixtures';

const request = 'r'.repeat(43);
const path = '/authorize?request=' + request;
const login = '/login?return_to=' + encodeURIComponent(path);
const app = { clientId: 'worth', origin: 'https://worth.aidenjang.com' };
const callback = app.origin + '/auth/callback?state=' + 's'.repeat(43);
const user = { id: 'owner', email: 'alex@example.test' };

async function mockApp(page: Page) {
  await page.route(app.origin + '/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<h1>Returned to worth</h1>' }),
  );
}

test('continue confirms the displayed account again if another tab changes it', async ({
  page,
}) => {
  const posts: unknown[] = [];
  const next = { id: 'other', email: 'rain@example.test' };
  const redirectTo = callback + '&code=' + 'c'.repeat(43);
  await mockApp(page);
  await page.route('**/auth/authorize*', (route) => {
    const call = route.request();
    if (call.method() === 'GET') {
      expect(new URL(call.url()).search).toBe('?request=' + request);
      return route.fulfill({ json: { ...app, user: posts.length ? next : user } });
    }
    expect(call.headers()['origin']).toBe(new URL(call.url()).origin);
    expect(call.headers()['referer']).toBeUndefined();
    posts.push(call.postDataJSON());
    return posts.length === 1
      ? route.fulfill({ status: 409, json: { error: 'ACCOUNT_CHANGED' } })
      : route.fulfill({ json: { redirectTo } });
  });

  await page.goto(path);
  await expect(page.getByText('worth.aidenjang.com')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Use a different account' })).toHaveAttribute(
    'href',
    login,
  );
  await expect(page.locator('main')).not.toContainText(user.email);
  expect(posts).toHaveLength(0);
  await page.getByRole('button', { name: 'Continue as al•••@example.test' }).click();
  await expect(page.getByRole('alert')).toContainText('Your session changed');
  expect(posts).toEqual([{ request, action: 'continue', accountId: user.id }]);
  await page.getByRole('button', { name: 'Continue as ra•••@example.test' }).click();
  await expect(page).toHaveURL(redirectTo);
  expect(posts).toHaveLength(2);
  expect(posts[1]).toEqual({ request, action: 'continue', accountId: next.id });
});

test('signed-out users can choose sign-in or cancel without issuing a code', async ({ page }) => {
  const redirectTo = callback + '&error=access_denied';
  const posts: unknown[] = [];
  await mockApp(page);
  await page.route('**/auth/authorize*', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { ...app, user: null } });
    posts.push(route.request().postDataJSON());
    return route.fulfill({ json: { redirectTo } });
  });

  await page.goto(path);
  await expect(page.getByRole('link', { name: 'Sign in to continue' })).toHaveAttribute(
    'href',
    login,
  );
  await expect(page.getByRole('button', { name: /Continue as/ })).toHaveCount(0);
  expect(posts).toHaveLength(0);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(redirectTo);
  expect(posts).toEqual([{ request, action: 'cancel', accountId: null }]);
});

test('retries reject another app’s callback and extra callback credentials', async ({ page }) => {
  let status = 503;
  let decisions = 0;
  const target = callback + '&code=' + 'c'.repeat(43);
  const invalid = [target.replace('worth.', 'bloomnote.'), target + '&token=forbidden'];
  await page.route('https://*.aidenjang.com/**', (route) => route.abort());
  await page.route('**/auth/authorize*', (route) => {
    if (route.request().method() === 'GET') {
      return route.fulfill({ status, json: status === 200 ? { ...app, user } : {} });
    }
    return route.fulfill({ json: { redirectTo: invalid[decisions++] } });
  });

  await page.goto(path);
  const retry = page.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeVisible();
  status = 200;
  for (let index = 0; index < invalid.length; index++) {
    await retry.click();
    await page.getByRole('button', { name: /Continue as/ }).click();
    await expect(retry).toBeVisible();
    await expect(page).toHaveURL(path);
  }
  status = 400;
  await retry.click();
  await expect(page.getByRole('alert')).toContainText('invalid or has expired');
  await expect(retry).toHaveCount(0);
  expect(decisions).toBe(invalid.length);
});

test('ambiguous request links never start authorization', async ({ page }) => {
  let calls = 0;
  await page.route('**/auth/authorize*', (route) => {
    calls++;
    return route.fulfill({ json: { ...app, user } });
  });
  await page.goto(path + '&request=' + request);
  await expect(page.getByRole('alert')).toContainText('invalid or has expired');
  expect(calls).toBe(0);
});
