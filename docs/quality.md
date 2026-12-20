# Quality checks

Run `pnpm run verify` before committing. Use the narrower commands while iterating.

| Command                                     | Coverage                                                                                                                         |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm run verify:fast`                      | Types, lint, unused code, CSS variables, size, comments, documentation, migrations, formatting, dependency audit and guard tests |
| `pnpm run verify:core`                      | Fast checks plus builds, unused CSS classes and unit tests                                                                       |
| `pnpm --filter @aidenjang/auth-web run e2e` | Desktop Chromium and phone-sized WebKit journeys                                                                                 |

Playwright starts a local Worker, applies local migrations and starts Vite. Keep ports 34100
and 34110 free. The production-build tests use a stub for the challenge widget. Account
journeys use local development settings and read disposable email links from the Worker log.
Keep production credentials and real accounts out of these tests.

## Interface and device checks

Use the [interface guide](DESIGN.md) to compare desktop and phone layouts. Check keyboard
focus, reduced motion, long text, empty lists, loading states and recovery after a failed request.

For changes involving native behavior, use a disposable account on a physical device.

- Follow a sign-in link from an app. Check the destination, autofill, keyboard, challenge,
  provider cancellation and passkey prompt. Confirm that a successful sign-in returns to the app.
- Open a reset link from the mail app and check that the old password stops working.
- Navigate the legal pages with VoiceOver or TalkBack. Check heading focus and contents links.
- Revoke a second session and verify access ends on that device. Check the downloaded export
  and confirm the distinction between identity deletion and app data before testing deletion.

Record the device, browser, result and any checks left untested. Browser emulation alone
cannot verify native prompts, screen-reader speech or email delivery.

## Review artifacts

Keep screenshots, traces and reports in ignored `test-results/` directories or temporary storage.
Use synthetic data. Exclude credentials, cookies, account exports and email links from shared
evidence. See [observability](OBSERVABILITY.md) for safe error reporting.
