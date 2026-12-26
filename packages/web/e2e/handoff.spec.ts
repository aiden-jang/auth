import { expect, test } from './fixtures';
import { linkEmailedTo } from './mail';

const destination = 'https://owewell.aidenjang.com/g/handoff?tab=activity';
const password = 'violet journal oak wander';

test('email verification keeps the app destination and offers an explicit return', async ({
  page,
}) => {
  const email = `handoff-verify-${Date.now()}@test.dev`;
  const response = await page.request.post('/auth/register', {
    data: { email, password, displayName: 'Handoff', returnTo: destination },
  });
  expect(response.status()).toBe(201);
  const link = await linkEmailedTo(email, '/verify-email');
  expect(new URL(link).searchParams.get('return_to')).toBe(destination);
  await page.goto(link);
  await expect(page.getByRole('button', { name: 'Confirm my email' })).toBeVisible();
  await expect(page).not.toHaveURL(/token=/);
  await page.getByRole('button', { name: 'Confirm my email' }).click();
  await expect(page.getByRole('heading', { name: 'Email verified', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Continue to owewell' })).toHaveAttribute(
    'href',
    destination,
  );
});

test('password recovery carries the destination from email through sign-in', async ({ page }) => {
  const email = `handoff-reset-${Date.now()}@test.dev`;
  const response = await page.request.post('/auth/register', {
    data: { email, password, displayName: 'Handoff' },
  });
  expect(response.status()).toBe(201);
  await page.request.post('/auth/logout');
  await page.goto(`/forgot-password?return_to=${encodeURIComponent(destination)}`);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByRole('heading', { name: 'Check your inbox', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to sign in', exact: true })).toHaveAttribute(
    'href',
    `/login?return_to=${encodeURIComponent(destination)}`,
  );
  const link = await linkEmailedTo(email, '/reset-password');
  expect(new URL(link).searchParams.get('return_to')).toBe(destination);
  await page.goto(link);
  const next = 'a new handoff password';
  await page.getByLabel('New password', { exact: true }).fill(next);
  await page.getByLabel('Confirm new password').fill(next);
  await page.getByRole('button', { name: 'Set new password' }).click();
  await expect(page.getByRole('heading', { name: 'Password updated', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Sign in', exact: true }).click();
  expect(new URL(page.url()).searchParams.get('return_to')).toBe(destination);
  await page.route(destination, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<h1>Returned to the bill</h1>' }),
  );
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(next);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Returned to the bill' })).toBeVisible();
  expect(page.url()).toBe(destination);
});

test('an app return rechecks the active account before continuing', async ({ page }) => {
  let identity = 'first';
  await page.route('**/auth/central/me', (route) =>
    route.fulfill({
      json: { user: { id: identity, email: identity + '@test.dev' }, sudoUntil: null },
    }),
  );
  await page.route(destination, (route) => route.fulfill({ body: 'Done' }));
  const login = '/login?return_to=' + encodeURIComponent(destination);
  await page.goto(login);
  const first = page.getByRole('button', { name: 'Continue as fi•••@test.dev' });
  await expect(first).toBeVisible();
  identity = 'second';
  await first.click();
  await expect(page.getByRole('alert')).toContainText('Your account changed');
  await page.getByRole('button', { name: 'Use a different account' }).click();
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('');
  await page.goto(login);
  await page.getByRole('button', { name: 'Continue as se•••@test.dev' }).click();
  await expect(page).toHaveURL(destination);
});
