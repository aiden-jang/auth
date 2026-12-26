# Accounts

[Accounts](https://accounts.aidenjang.com/login) is the shared sign-in service for Aiden Jang’s apps.
Sign in with a password, Google, or a passkey. From [your account](https://accounts.aidenjang.com/account)
you can edit your profile, review active devices, recover access, and export or delete your identity.
Each app manages its own data.

A Cloudflare Worker serves the [React interface](packages/web) and [Hono API](packages/api).
D1 stores identities and session token hashes. A Durable Object enforces rate limits.

## Run locally

Use Node 22.17 or later in the 22.x series and the pnpm version pinned in `package.json`.

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm run build
pnpm --filter @aidenjang/auth-api run db:migrate:local
```

Start the Worker and web app in separate terminals.

```sh
pnpm --filter @aidenjang/auth-api run dev
```

```sh
pnpm --filter @aidenjang/auth-web run dev
```

Open [local sign-in](http://localhost:34110/login). Vite proxies API requests to the
[local Worker](http://localhost:34100/health). With the loopback URL set by the dev script
and no mail key, verification and reset links appear in the Worker log. Keep those links private.
See [provider configuration](packages/api/DEPLOY.md) for optional local settings.

## Integrate an app

Use the [app-session adapter](packages/client) for app-specific sign-in through Accounts.
Each app keeps its own host-only credential and checks it through its assigned Worker binding.
See the [rollout and retirement checks](docs/SESSION-ROLLOUT.md) before switching an app.
Existing clients can still use `platform_session` for identity lookup during migration.
Handle `signed-in`, `signed-out` and `unavailable` separately so an outage preserves the user’s work.
Review the [trust boundary](ARCHITECTURE.md) and [integration steps](docs/API.md#adding-another-app).

The [app registry](packages/web/src/lib/apps.ts) supplies launcher links and branding for
recognized destinations. [Some listed apps](PLATFORM.md) work independently of Accounts.

## Verify and deploy

```sh
pnpm --filter @aidenjang/auth-web exec playwright install --with-deps chromium webkit
pnpm run verify
```

Verification runs the repository checks, dependency audit, builds, unit tests and browser
journeys. Playwright starts local servers and uses disposable accounts. See
[quality checks](docs/quality.md) for focused commands and real-device checks.

On pushes to `main`, [CI](https://github.com/aiden-jang/auth/actions/workflows/ci.yml)
runs core and browser checks in parallel. After both pass, it applies pending D1 migrations
and deploys the Worker with the verified web bundle. The SDK has a
[separate release process](CONTRIBUTING.md#publishing-the-sdk).

- [Deployment and rollback](docs/DEPLOY-CHECKLIST.md) · [Production health](https://accounts.aidenjang.com/health)
- [Observability](docs/OBSERVABILITY.md) · [Analytics](docs/ANALYTICS.md)
- [Security controls](docs/SECURITY.md) · [Report a vulnerability privately](https://github.com/aiden-jang/auth/security/advisories/new)
