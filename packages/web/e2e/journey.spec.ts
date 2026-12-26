import { expect, test, openEmailSignIn, selectAccountSection, type Page } from './fixtures';
import { linkEmailedTo } from './mail';

/*
 * Register, confirm the emailed link, sign out, sign back in. The unit suites know every route
 * answers correctly; only this knows whether a person can get through them in a browser.
 */

const password = 'violet journal oak wander';

function freshEmail(): string {
  return `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@test.dev`;
}

/*
 * The verification link, read out of the worker's own log.
 *
 * The database stores only the hash of a token, so the raw one exists nowhere but the mail. With
 * no RESEND_API_KEY the worker prints it instead of sending, which is the only way for a test to
 * follow the link a real person clicks.
 */
async function signUp(page: Page, email: string): Promise<void> {
  await page.goto('/signup');
  await page.getByLabel('Name').fill('E2E Person');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Confirm email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
}

test('register, verify by the emailed link, sign out and back in', async ({ page }) => {
  const email = freshEmail();

  await signUp(page, email);
  await expect(page.getByRole('heading', { name: 'Your apps' })).toBeVisible();
  await expect(page.locator('.hub-identity').getByText(email, { exact: true })).toBeVisible();

  // A brand-new account has not proved its address yet, and the page says so.
  await selectAccountSection(page, 'Profile');
  await expect(page.getByText('Unverified', { exact: true })).toBeVisible();

  await page.goto(await linkEmailedTo(email, '/verify-email'));
  await expect(page.getByRole('button', { name: 'Confirm my email' })).toBeVisible();
  await expect(page).not.toHaveURL(/token=/);
  await page.getByRole('button', { name: 'Confirm my email' }).click();
  await expect(page.getByRole('heading', { name: 'Email verified', exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Go to your account', exact: true }).click();
  await selectAccountSection(page, 'Profile');
  await expect(page.getByText('Verified', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Log out' }).click();
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page).toHaveURL(/\/login/);

  /*
   * The session has to be gone on the server, not just off the screen. Asking for /account again
   * is what tells them apart: a cleared screen with a live cookie would still render it.
   */
  await page.goto('/account');
  await expect(page).toHaveURL(/\/login/);

  await openEmailSignIn(page);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();

  await expect(page.getByRole('heading', { name: 'Your apps' })).toBeVisible();
  // Verified once, still verified: confirming survives signing out.
  await selectAccountSection(page, 'Profile');
  await expect(page.getByText('Verified', { exact: true })).toBeVisible();
});

test('a wrong password says so and signs nobody in', async ({ page }) => {
  const email = freshEmail();
  await signUp(page, email);
  await expect(page.getByRole('heading', { name: 'Your apps' })).toBeVisible();
  await page.getByRole('button', { name: 'Log out' }).click();
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page).toHaveURL(/\/login/);

  await openEmailSignIn(page);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill('not the password');
  await page.getByRole('button', { name: 'Log in' }).click();

  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
  await page.goto('/account');
  await expect(page).toHaveURL(/\/login/);
});

/* A link somebody re-clicked a week later has to say so, not sit on "Confirming...". */
test('a spent or bogus verification link fails plainly', async ({ page }) => {
  await page.goto('/verify-email?token=nothing-like-a-real-token');
  await expect(page.getByRole('button', { name: 'Confirm my email' })).toBeVisible();
  await expect(page).not.toHaveURL(/token=/);
  await page.getByRole('button', { name: 'Confirm my email' }).click();
  await expect(
    page.getByRole('heading', { name: 'Link expired or invalid', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Go to your account', exact: true })).toHaveAttribute(
    'href',
    '/account',
  );
});

/* Every test runs in a fresh context, so this is the never-held-a-passkey case. */
test('a fresh browser offers a passkey without automatically prompting', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByLabel('Email', { exact: true })).toBeVisible();
  const passkey = page.getByRole('button', { name: /passkey/i });
  // WebKit on Windows exposes a placeholder object without a credentials API.
  const canSignIn = await page.evaluate(
    () =>
      typeof window.PublicKeyCredential === 'function' &&
      typeof navigator.credentials?.get === 'function',
  );
  if (canSignIn) await expect(passkey).toBeVisible();
  else {
    await expect(passkey).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Log in', exact: true })).toBeEnabled();
  }
});
