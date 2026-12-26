import { expect, test } from './fixtures';

test('enroll, use a discoverable passkey and confirm removal without a password', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Virtual authenticator requires Chromium CDP.');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await page.addInitScript(() => {
    Object.defineProperty(PublicKeyCredential, 'isConditionalMediationAvailable', {
      value: async () => false,
    });
  });
  const email = 'passkey-' + crypto.randomUUID() + '@test.dev';
  const reg = await page.request.post('/auth/register', {
    data: { email, displayName: 'Passkey test', password: 'violet journal oak wander' },
  });
  expect(reg.status()).toBe(201);
  const { user } = await reg.json();
  await page.goto('/account#account-security');
  const section = page.getByRole('region', { name: 'Passkeys', exact: true });
  await section.getByRole('button', { name: 'Add passkey' }).click();
  await expect(section.getByRole('button', { name: 'Remove', exact: true })).toBeVisible();
  await page.request.post('/auth/logout');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/login');
  await page.getByRole('button', { name: 'Sign in with a passkey' }).click();
  await expect(page).toHaveURL(/\/account$/);
  expect((await (await page.request.get('/auth/central/me')).json()).user.id).toBe(user.id);
  await page.goto('/account#account-security');
  // Request a fresh confirmation without waiting for the ten-minute window.
  await page.route(
    '**/auth/passkeys/delete',
    (route) =>
      route.fulfill({
        status: 403,
        json: {
          error: 'REAUTH_REQUIRED',
          canUsePassword: true,
          canUsePasskey: true,
          accountId: user.id,
        },
      }),
    { times: 1 },
  );
  await section.getByRole('button', { name: 'Remove', exact: true }).click();
  const proof = page.waitForResponse('**/auth/passkeys/reauth/verify');
  await page.getByRole('button', { name: 'Confirm with a passkey' }).click();
  expect((await proof).status()).toBe(200);
  await expect(section.getByText('None added', { exact: true })).toBeVisible();
  expect((await (await page.request.get('/auth/passkeys')).json()).passkeys).toEqual([]);
});
