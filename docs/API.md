# Accounts API

The [Accounts Worker](../packages/api) serves the identity API and account interface.
Participating apps resolve sessions from their own Workers using
[`@aidenjang/auth-client`](../packages/client). See the [platform overview](../PLATFORM.md)
for app-specific access models and [Adding another app](#adding-another-app) for integration steps.

## Base URLs

| Service                               | Production                       | Local                    |
| ------------------------------------- | -------------------------------- | ------------------------ |
| Auth (`/auth/*`, `/health`, login UI) | `https://accounts.aidenjang.com` | `http://localhost:34100` |

## Auth model

- Accounts uses a host-only `__Host-accounts` cookie, or `accounts_local` on plain HTTP
  loopback. Migrated apps use `__Host-<clientId>-session` on their own HTTPS host. These
  are independent random credentials. Production cookies use HttpOnly, Secure, Path=/ and SameSite=Lax.
- During migration, a separate `platform_session` credential scoped to `COOKIE_DOMAIN`
  supports legacy app identity lookup. Pre-migration sessions work only for this legacy flow.
  The next Accounts visit requires sign-in. The old domain cookie cannot supply recent proof.
- Session endpoints return `401` without a valid credential. All `/auth/*` responses, including
  refusals, are `no-store`. Only the Accounts UI origin may make browser writes. Configured
  `CORS_ORIGINS` can read the legacy lookup. Rejected origins receive `403 ORIGIN_NOT_ALLOWED`.
  Origin-free server calls remain supported except for the browser authorization decision.

New passwords must have 15–200 Unicode code points and pass the common password check.
The API returns `PASSWORD_POLICY` and an actionable message. Existing passwords still work.
Password login returns the same `401 INVALID_CREDENTIALS` for a missing user, a Google-only
account or a wrong password. Registration retains `409 EMAIL_TAKEN`.

---

## Auth service: `packages/api`

| Method | Path                        | Auth     | Rate | Notes                                                                            |
| ------ | --------------------------- | -------- | ---- | -------------------------------------------------------------------------------- |
| GET    | `/health`                   | public   |      | Liveness: `{ status, service }`                                                  |
| POST   | `/auth/register`            | public   | ✓    | `{ email, password, displayName }` → sets session                                |
| POST   | `/auth/login`               | public   | ✓    | `{ email, password }` → sets session                                             |
| POST   | `/auth/logout`              | public   |      | Revokes this browser's parent and children. Ambiguous credentials fail closed.   |
| GET    | `/auth/me`                  | legacy   |      | `{ user }` with id, email, displayName and emailVerified only                    |
| GET    | `/auth/central/me`          | session  |      | `{ user, sudoUntil }` including credential settings for Accounts                 |
| GET    | `/auth/authorize`           | public   | ✓    | Query `request` returns `{ clientId, origin, user: { id, email } or null }`      |
| POST   | `/auth/authorize`           | decision | ✓    | `{ request, accountId, action }` returns `{ redirectTo }` for the fixed callback |
| POST   | `/auth/forgot-password`     | public   | ✓    | `{ email }` → identical successful response for known/unknown addresses          |
| POST   | `/auth/reset-password`      | public   | ✓    | `{ token, newPassword }`                                                         |
| POST   | `/auth/verify-email`        | public   | ✓    | Explicit confirmation of a one-time email link                                   |
| POST   | `/auth/resend-verification` | session  | ✓    | Re-sends to the address on the account                                           |
| POST   | `/auth/update-profile`      | session  |      | `{ displayName }`                                                                |
| GET    | `/auth/export`              | session  |      | Account data, including safe passkey metadata; credentials excluded              |

`GET /auth/export` includes the profile, sign-in methods, active devices, the complete stored security history, and
passkey labels, backup status, and timestamps. Passkey credential IDs and keys are excluded,
alongside passwords and session identifiers. All data is scoped to the signed-in account.

### Password-manager discovery

`/.well-known/change-password` (GET) redirects to `/account?password=change`, opening
the password form. Signed-out users return there after signing in. The probe
`/.well-known/resource-that-should-not-exist-whose-status-code-should-not-be-200` (GET)
returns a real 404 instead of the single-page fallback.

### Proving the session again

Anything that changes how the account signs in needs a session that proved itself in the last 10
minutes, and answers `403 REAUTH_REQUIRED` otherwise. See [SECURITY.md](SECURITY.md).

| Method | Path                      | Auth    | Rate | Notes                                                        |
| ------ | ------------------------- | ------- | ---- | ------------------------------------------------------------ |
| POST   | `/auth/reauth`            | session | ✓    | `{ password }` → re-opens the window                         |
| POST   | `/auth/change-password`   | session | ✓    | `{ currentPassword, newPassword }`; the old one is the proof |
| POST   | `/auth/set-password`      | step-up | ✓    | For an account that signs in with Google only                |
| POST   | `/auth/disconnect-google` | step-up | ✓    | Refused if it would leave no way in                          |
| POST   | `/auth/delete-account`    | step-up | ✓    | Password, or the email typed out for a passwordless account  |

### Google

| Method | Path                    | Auth    | Rate | Notes                                                                                        |
| ------ | ----------------------- | ------- | ---- | -------------------------------------------------------------------------------------------- |
| GET    | `/auth/google`          | public  | ✓    | Start Google sign-in                                                                         |
| POST   | `/auth/google/link`     | step-up | ✓    | Return a provider URL for explicit linking                                                   |
| POST   | `/auth/google/reauth`   | session | ✓    | Accept a validated returnTo and require the same provider subject with recent authentication |
| GET    | `/auth/google/callback` | public  |      | Consume the browser-bound transaction and check the signed token                             |

A matching email alone never links accounts. An existing email with a new subject returns
`link_required`. Sign in to the existing account first and use Connect.

### Passkeys

Options return `{ options, flow }`. Include that flow with the response in the verification POST.
Keep the browser cookies for each tab. A failed verification also spends its challenge.
A stale session receives `403 REAUTH_REQUIRED` with eligible methods and the current account ID.

| Method | Path                              | Auth    | Rate | Notes                                                   |
| ------ | --------------------------------- | ------- | ---- | ------------------------------------------------------- |
| GET    | `/auth/passkeys`                  | session |      | The caller's own keys                                   |
| POST   | `/auth/passkeys/register/options` | step-up | ✓    | Starts the ceremony                                     |
| POST   | `/auth/passkeys/register/verify`  | step-up |      | Completes it; mails the owner                           |
| POST   | `/auth/passkeys/login/options`    | public  | ✓    | Identical whether or not an account exists              |
| POST   | `/auth/passkeys/login/verify`     | public  | ✓    | Signs in; refuses a regressed counter as a clone        |
| POST   | `/auth/passkeys/reauth/options`   | session | ✓    | Limit eligible credentials to the current account       |
| POST   | `/auth/passkeys/reauth/verify`    | session | ✓    | Verify the user and refresh proof for this session only |
| POST   | `/auth/passkeys/rename`           | session |      | `{ id, label }`, scoped to the owner                    |
| POST   | `/auth/passkeys/delete`           | step-up |      | Scoped to the owner; mails them                         |

### Devices

| Method | Path                           | Auth    | Rate | Notes                                    |
| ------ | ------------------------------ | ------- | ---- | ---------------------------------------- |
| GET    | `/auth/sessions`               | session |      | Signed-in devices, newest activity first |
| POST   | `/auth/sessions/rename`        | session |      | `{ id, label }`, scoped to the owner     |
| POST   | `/auth/sessions/revoke`        | session |      | `{ id }`, scoped to the owner            |
| POST   | `/auth/sessions/revoke-others` | session |      | Keeps this device signed in              |

The Rate column marks per-IP limits. Registration, login, reset requests and verification resends also use recipient limits.

## Adding another app

Register a dedicated HTTPS origin in `packages/shared/sessionClients.ts` and add the app’s
branding and approved destination. Give it its own named Worker entrypoint and provision
only that binding to the app Worker. A client ID in a body cannot select another entrypoint.

| Client    | Binding entrypoint on `aidenjang-auth` | Exact callback                                  |
| --------- | -------------------------------------- | ----------------------------------------------- |
| worth     | WorthSessions                          | `https://worth.aidenjang.com/auth/callback`     |
| bloomnote | BloomnoteSessions                      | `https://bloomnote.aidenjang.com/auth/callback` |
| mrrp      | MrrpSessions                           | `https://mrrp.aidenjang.com/auth/callback`      |
| owewell   | OwewellSessions                        | `https://owewell.aidenjang.com/auth/callback`   |

Use the [app-session adapter](../packages/client) for the app’s same-origin handlers.
Keep the local path, query and fragment in the temporary app-only browser transaction.
Start only on user action. The browser visits Accounts with a random request handle valid
for ten minutes. The decision requires an exact Accounts Origin and the displayed account
ID (null when signed out). `continue` needs a live central session. A changed account returns 409. `cancel` consumes the request and returns `error=access_denied` with the original state.

### Private service contract

The binding accepts JSON POSTs to `https://accounts.internal` with the assigned `clientId`,
without browser cookies or Origin. The public HTTP Worker does not expose these operations.

| Operation   | Additional fields                                           | Successful response                                                |
| ----------- | ----------------------------------------------------------- | ------------------------------------------------------------------ |
| `/begin`    | `redirectUri`, random `state`, S256 `codeChallenge`         | `{ request }`                                                      |
| `/exchange` | `redirectUri`, `state`, `code`, `codeVerifier`              | `{ token, expiresAt }` with absolute UTC expiry                    |
| `/resolve`  | `token`                                                     | `{ user }` with the same four identity fields as the legacy lookup |
| `/revoke`   | `token` and/or `pending` (up to 32 browser flow challenges) | `{ ok: true }`                                                     |

The single-use code expires after 60 seconds. Redemption rotates any existing app session for
that parent and client. The app callback immediately redirects to the validated local target.
Suppress query logging, referrers and caching. Keep session credentials out of URLs.

Resolve every protected request, reconnect and privileged action on a live connection.
Keep ownership and quota checks local. A missing cookie or `401 INVALID_SESSION` means signed
out. `400 INVALID_GRANT` rejects a transaction. Treat `403 INVALID_CLIENT` as a configuration
problem. On a timeout, malformed response, rate limit or service failure deny protected work
and preserve user data. Avoid positive caching and automatic sign-in after local logout.

App logout revokes only the corresponding child and pending browser flows. Use the Accounts
`/logout` confirmation for browser-wide sign-out. Parent expiry, device revocation, password
reset or account deletion invalidate linked sessions even if an app cookie remains.

### Legacy lookup retirement

In dual mode, a server may send `X-Accounts-Client` with its registered name and version
(e.g. `worth/0.3.0`). Only fixed known values enter the aggregate counter. After
[retirement](SESSION-ROLLOUT.md), `GET /auth/me` returns 410 and never resolves an identity.
Accounts continues to use its own host-only credential. App logout has no effect on
another app's session, even when both point to the same user.

## Anonymous analytics

`POST /api/analytics` accepts at most 256 bytes with an exact same-origin `Origin`.
The JSON is a fixed `page_view` category or an allowlisted action name. It does not
resolve accounts, read private records, accept URLs/IDs/text, or set cookies.
Successful or ignored events return 204; foreign origins return 403, oversized bodies
413, and the independent per-IP edge limit 429. See the analytics guide for categories.
