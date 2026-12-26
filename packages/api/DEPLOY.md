# Accounts API deployment

A push to main triggers the deployment workflow. CI downloads the web bundle that passed checks,
applies pending migrations to `aidenjang-identity`, then deploys `aidenjang-auth`. It stops if migration
application fails. The existing GitHub token needs both Workers script editing and D1 editing.

For the complete process and rollback, see [the deployment checklist](../../docs/DEPLOY-CHECKLIST.md).

## Configuration

Bindings and the custom domain live in `wrangler.toml`. For local testing, copy [the optional template](.env.example)
to `.dev.vars` in the same directory and use test credentials.
Production secrets are managed in the Worker dashboard or an authenticated Wrangler session; never
extract a saved credential or paste a secret in a command history.

| Setting                                    | Purpose                                                                   |
| ------------------------------------------ | ------------------------------------------------------------------------- |
| `APP_URL`                                  | Accounts UI origin used for email and redirect URLs                       |
| `PASSWORD_ITERATIONS`                      | Set to `600000` only after sizing Worker CPU for stronger password writes |
| `COOKIE_DOMAIN`                            | Legacy cookie domain only. Omit locally.                                  |
| `CORS_ORIGINS`                             | Explicit comma-separated origins for credentialed browser reads           |
| `EMAIL_FROM`, `RESEND_API_KEY`             | Mail sender and delivery provider credential                              |
| `TURNSTILE_SECRET`                         | Server challenge verification; pairs with the public web site key         |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth server configuration                                         |

The CI build supplies `VITE_GOOGLE_ENABLED=true` and the public `VITE_TURNSTILE_SITE_KEY`.
Server provider secrets stay on the Worker. Keep frontend flags and server configuration paired;
a server challenge without the corresponding widget blocks login and recovery. Google’s callback
is `/auth/google/callback` on the auth Worker origin.

## Manual recovery

From the repository root, run complete verification first. An authorized manual deployment uses
`pnpm --filter @aidenjang/auth-api run deploy`, which builds the UI, migrates D1, then deploys.
Provide the same public build flags as CI. `deploy:assets` is for CI’s already-verified artifact;
it does not build the UI. Avoid a bare Wrangler deployment that skips pending migrations.

## Local development

Build the web app and apply local migrations before starting the Worker. The README’s API command
sets `APP_URL` to the local web origin. Without a mail key, only explicit HTTP(S) loopback
origins print dev mail; a nonlocal origin logs a configuration error without message contents.
The local bot challenge is unconfigured. Production configuration is independent.

## Credential rollout

Apply migration `0010_isolate_app_sessions` before deploying the Worker. Existing rows remain
legacy. Users need a fresh sign-in for account management and app authorization. Keep
`COOKIE_DOMAIN` while Worth, Owewell, Bloomnote and mrrp use 0.2 clients. These clients retain
the origin-free identity lookup and require no binding until their individual cutovers.

Publish the [SDK](../client) separately. For each app, provision only its
[assigned binding](../../docs/API.md#adding-another-app), enable query redaction and test
with separate HTTPS hosts before switching its identity endpoint. Validate local sign-out,
confirmed global sign-out, device revocation and unavailable responses. If a client fails,
disable new starts and revert that app’s rollout explicitly. Never fall back to the shared
cookie on a failed lookup. Keep the new Accounts credential checks and schema in place.
Recheck the caller inventory and [aggregate baseline](../../docs/ANALYTICS.md) before rollout.

Confirm the Turnstile site key and Worker secret together with a valid and a refused challenge.
Test both Google callback destinations with synthetic accounts, including a linked address
that differs from the Accounts email. Use two browser profiles for revocation. Check synced
keys, cancellation and phone-assisted sign-in on iOS Safari and Android Chrome.

Follow the [rollout guide](../../docs/SESSION-ROLLOUT.md) for staged consumer checks and the LEGACY_SESSIONS switch.

The local Worker accepted both PBKDF2 work factors. Its wall times include host scheduling
and cannot establish a production CPU budget. No Wasm verifier ships in this release.

1. Verify the migration and host-only cookie flags. Confirm pre-migration credentials can
   only use the legacy identity flow and cannot satisfy a request for recent proof.
2. Register the exact Google callback relative to APP_URL. For local Vite use
   `http://localhost:34110/auth/google/callback`. Enable the Google
   [authentication time claim](https://developers.google.com/identity/openid-connect/openid-connect)
   before relying on Google for step-up. If it is absent or stale, users can still sign in and
   use a verified passkey, password or mailbox recovery. Never substitute the token issue time.
3. Ship the password reader first. The previous and target formats both encode the PBKDF2-SHA256
   work factor. An unconfigured Worker keeps the previous write cost. In staging compare login,
   registration, recovery and confirmation latency, CPU, concurrent memory, error rates and cost.
   Test the worst case of checking a legacy password and upgrading it in one request.
4. Set PASSWORD_ITERATIONS to 600000 after confirming capacity on the intended Workers plan.
   Successful password login conditionally upgrades the stored hash. Removing the setting stops
   new upgrades. Keep a compatible reader deployed for hashes already upgraded. Do not downgrade
   stored credentials or restore revoked sessions during rollback.
5. Check alert delivery and monitor callback refusals, unavailable responses and reset completion
   against the pre-release baseline. Keep provider bodies, credentials and private links out of logs.
   The SDK update requires separate authorized publication and consumer upgrades.
