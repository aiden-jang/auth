# Security posture

What Accounts enforces and where its trust boundary ends.

Report vulnerabilities through [private reporting](https://github.com/aiden-jang/auth/security/advisories/new). Do not include session cookies, passwords, email links, or account exports in public issues.

GitHub runs dependency, CodeQL, and secret scans, with push protection enabled. Full dependency auditing is also a required CI gate.

## Identity & sessions

- [Password storage and staged cost upgrade](../packages/api/DEPLOY.md). Registration and password sign-in use Cloudflare Turnstile when configured.
- Accounts and migrated apps set distinct host-only `__Host-` cookies with Secure, HttpOnly,
  SameSite=Lax and Path=/. D1 stores token hashes. The 30-day absolute parent expiry caps
  every child, and every protected app request requires live validation of both.
- A separate domain cookie, `platform_session`, remains a bearer credential for legacy apps.
  It cannot authorize a new grant, read account settings or supply recent proof. Treat all
  sibling deployments as trusted until the last legacy consumer is retired.
- Only the client-specific Worker entrypoint may create a pending transaction or exchange
  a one-use code. The callback checks the browser transaction, state and S256 verifier.
  Never log query strings, transaction cookies, private destinations or request bodies.
  [Integration and revocation](API.md#adding-another-app) cover rollout and failure handling.
- An app must not read an outage as a sign-out. `/auth/me` failing means the session is unproven,
  not absent: treat `unavailable` as "keep them as they were". `getSessionUser` cannot tell the two
  apart, so apps still on it read an outage as signed out.
- Per-IP rate limiting on auth actions (login/register/verify) via a Durable Object.

[Legacy retirement](SESSION-ROLLOUT.md) disables validation and issuance together. Retiring a domain cookie requires expiring the original domain and path in browsers and invalidating its server-side access.

## Step-up re-authentication

A session cookie proves who you were when you signed in, not that you are still at the keyboard.
Anything that changes how the account can be signed into afterwards needs a session that proved
itself within the last 10 minutes (`SUDO_WINDOW_MS`), and answers `403 REAUTH_REQUIRED` otherwise.
The window runs from the last proof, never extended by activity, and a window that ordinary use
extended would never close for a stolen cookie either.

The gate applies to connecting Google, adding a passkey, removing a passkey, setting a password on a passwordless
account, unlinking Google, and deleting a passwordless account.

Adding a passkey belongs there for a reason worth stating: changing a password revokes every
session but does not remove credentials, so a passkey registered by somebody else keeps working
after the owner has done everything they were told to do.

Changing a password is not gated: it asks for the current password, which is the same proof.
Deleting an account that has a password asks for that password. Reading, renaming and signing
other devices out are not gated; gating ordinary use would make the window a nuisance rather than
a defence.

## Transport & response headers

Accounts applies response headers through `packages/api/src/harden.ts`. Other apps deploy
their own policies with their code or static assets. There is no shared runtime header service.

| Header                      | Value / intent                                                                                                                                                                                                                                 |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Content-Security-Policy`   | `default-src 'self'` baseline; `script-src 'self'` (no inline scripts in prod bundles); `style-src 'unsafe-inline'` for React/Vite styles; images `data:`/`blob:`; Google Fonts allowed; `frame-ancestors 'none'`; `upgrade-insecure-requests` |
| `Strict-Transport-Security` | 2 years, `includeSubDomains; preload`                                                                                                                                                                                                          |
| `X-Content-Type-Options`    | `nosniff`                                                                                                                                                                                                                                      |
| `X-Frame-Options`           | `DENY` (clickjacking; belt-and-suspenders with `frame-ancestors`)                                                                                                                                                                              |
| `Referrer-Policy`           | `no-referrer`                                                                                                                                                                                                                                  |
| `Permissions-Policy`        | camera/mic/geolocation/payment/usb off by default (wherever overrides to allow geolocation)                                                                                                                                                    |

The CSP is intentionally conservative so the SPAs run unchanged; tighten per app after
browser-verifying on deploy. Anything cross-origin a specific app needs goes through the `csp`
override rather than loosening the shared default.

## CSRF

- `SameSite=Lax` limits cookie attachment to cross-site requests. Sibling subdomains remain
  same-site, so this does not isolate one app from another.
- Accounts restricts browser writes to its own UI. Configured sibling origins can read only
  `/auth/me`. Existing server requests without Origin remain supported. The browser’s
  authorization decision and the app’s start and logout actions require an exact Origin.

## Provider diagnostics

OAuth and mail failures log operation/status information without provider response bodies.
A missing production mail key logs a configuration error, never the recipient or credential-bearing
message. Only an explicit HTTP(S) loopback `APP_URL` enables dev-mail output.

## Dependencies

- `.github/dependabot.yml`: weekly npm (workspace-wide) + GitHub Actions updates, minor/patch
  grouped; major upgrades are reviewed deliberately.
- CI (`.github/workflows/ci.yml`) requires repository/unit/build checks and browser journeys; deployment reuses the verified web artifact after D1 migrations succeed.

## Known gaps / follow-ups

- Registration answers `409 EMAIL_TAKEN`, which does tell a caller whether an address has an
  account. Accepted deliberately: the alternative makes sign-up unusable. Successful `forgot-password` requests return the same `200` response for known and unknown addresses.

## Credential control

- Google uses an authorization code with PKCE and signed ID tokens. Each flow has a separate
  host-only cookie and one-use server row. The provider subject identifies existing accounts.
  A sign-in on a third-party email address leaves contact verification to Accounts.
- Passkey enrollment and confirmation require device user verification. Older credentials may
  sign in without verification, but those sessions need fresh proof for sensitive actions.
  Unknown proof metadata and missing Google authentication time never open the proof window.
- Resetting a password with a valid mailbox link can establish a first password. A successful
  reset invalidates pending reset grants and sessions in one transaction. The owner receives
  an alert. Other sign-in methods remain available for review.
- The Chromium virtual authenticator runs enrollment, login, reauthentication and removal.
  Physical-device checks remain necessary for native prompts and recovery from email.
