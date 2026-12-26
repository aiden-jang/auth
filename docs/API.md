# Accounts API

The [Accounts Worker](../packages/api) serves the identity API and account interface.
Participating apps forward the session cookie from their own Workers using
[`@aidenjang/auth-client`](../packages/client). See the [platform overview](../PLATFORM.md)
for app-specific access models and [Adding another app](#adding-another-app) for integration steps.

## Base URLs

| Service                               | Production                       | Local                    |
| ------------------------------------- | -------------------------------- | ------------------------ |
| Auth (`/auth/*`, `/health`, login UI) | `https://accounts.aidenjang.com` | `http://localhost:34100` |

## Auth model

- Login and register set the session cookie **`platform_session`** (httpOnly, `SameSite=Lax`),
  scoped to `COOKIE_DOMAIN` (`.aidenjang.com`) in production. Sibling hosts receive this cookie
  even when their apps use independent sessions.
- Participating apps normally resolve sessions on the server.
  - Sign-in / sign-out are **full-page redirects** to the auth origin (`/login`, `/logout`
    with a `return_to`), so the cookie is set by a top-level navigation.
  - An app validates a request **server-side** by forwarding the incoming cookie to the auth
    service's `GET /auth/me` (see `@aidenjang/auth-client`). Each app surfaces the result at its
    own same-origin `/me` endpoint.
- Protected endpoints return `401` without a valid session. "Auth" column below: **public** =
  no session needed, **session** = requires the cookie.

Only the Accounts UI origin may make browser writes. The explicit `CORS_ORIGINS` entries
allow credentialed reads. Rejected writes return `403 ORIGIN_NOT_ALLOWED`. Server requests
without Origin still work. All `/auth/*` responses, including refusals, are `no-store`.

New passwords must have 15–200 Unicode code points and pass the common password check.
The API returns `PASSWORD_POLICY` and an actionable message. Existing passwords still work.
Password login returns the same `401 INVALID_CREDENTIALS` for a missing user, a Google-only
account or a wrong password. Registration retains `409 EMAIL_TAKEN`.

---

## Auth service: `packages/api`

| Method | Path                        | Auth    | Rate | Notes                                                                   |
| ------ | --------------------------- | ------- | ---- | ----------------------------------------------------------------------- |
| GET    | `/health`                   | public  |      | Liveness: `{ status, service }`                                         |
| POST   | `/auth/register`            | public  | ✓    | `{ email, password, displayName }` → sets session                       |
| POST   | `/auth/login`               | public  | ✓    | `{ email, password }` → sets session                                    |
| POST   | `/auth/logout`              | public  |      | Clears the session; harmless without one                                |
| GET    | `/auth/me`                  | session |      | `{ user, sudoUntil }`, or `401` signed out                              |
| POST   | `/auth/forgot-password`     | public  | ✓    | `{ email }` → identical successful response for known/unknown addresses |
| POST   | `/auth/reset-password`      | public  | ✓    | `{ token, newPassword }`                                                |
| POST   | `/auth/verify-email`        | public  | ✓    | Explicit confirmation of a one-time email link                          |
| POST   | `/auth/resend-verification` | session | ✓    | Re-sends to the address on the account                                  |
| POST   | `/auth/update-profile`      | session |      | `{ displayName }`                                                       |
| GET    | `/auth/export`              | session |      | Account data, including safe passkey metadata; credentials excluded     |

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

New apps live in their own repo and integrate with auth as a client:

1. `pnpm add @aidenjang/auth-client`, and build the app as a Cloudflare Worker on its own origin.
2. Validate sessions **server-side** by forwarding the incoming `platform_session` cookie to this
   service's `/auth/me`; never add per-app login. Expose a same-origin `/me` for the frontend.
3. Redirect to the shared auth origin for sign-in/out with `loginUrl` / `logoutUrl` (+ `return_to`).
4. Register approved return origins in `packages/shared/destinations.ts`. Add the app's origin to auth's `CORS_ORIGINS` if it calls `/auth/*` cross-origin.

## Anonymous analytics

`POST /api/analytics` accepts at most 256 bytes with an exact same-origin `Origin`.
The JSON is a fixed `page_view` category or an allowlisted action name. It does not
resolve accounts, read private records, accept URLs/IDs/text, or set cookies.
Successful or ignored events return 204; foreign origins return 403, oversized bodies
413, and the independent per-IP edge limit 429. See the analytics guide for categories.
