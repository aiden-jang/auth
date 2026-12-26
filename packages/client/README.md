# @aidenjang/auth-client

Use `@aidenjang/auth-client/app-session` for an app with its own host-only session. The package root still exports `getSessionUser` and `resolveSession` for legacy consumers. Choose a single session protocol per deployment. Falling back to a domain cookie after a failed app lookup would bypass app logout.

During migration, call `resolveSession(request, accountsOrigin, 'worth')` with your registered client in legacy mode. The optional third argument includes only the client name and SDK version in the legacy lookup header. For isolated sign-in, `startAppSignIn(accountsOrigin, '/saved#draft')` accepts a local destination override. Omitting it captures the current path, query and fragment.

## Worker setup

Register the exact HTTPS app origin and `/auth/callback` with Accounts. Give the app Worker a private Service Binding to its own Accounts entrypoint. The entrypoint identifies the client. Keep service calls out of public routes and browser code. For example, Worth uses this Wrangler configuration.

```toml
[[services]]
binding = "ACCOUNTS"
service = "aidenjang-auth"
entrypoint = "WorthSessions"
```

Mount all three auth handlers before any SPA or protected routes. Pass the incoming request unchanged and forward every response header, including each separate `Set-Cookie` header.

```ts
import { createAppSession } from '@aidenjang/auth-client/app-session';

export default {
  async fetch(request: Request, env: { ACCOUNTS: Fetcher }) {
    const session = createAppSession({
      clientId: 'worth',
      appOrigin: 'https://worth.aidenjang.com',
      accountsOrigin: 'https://accounts.aidenjang.com',
      service: env.ACCOUNTS,
    });
    switch (new URL(request.url).pathname) {
      case '/auth/start':
        return session.start(request);
      case '/auth/callback':
        return session.callback(request);
      case '/auth/logout':
        return session.logout(request);
      case '/api/me': {
        const outcome = await session.resolve(request);
        const headers = { 'Cache-Control': 'no-store' };
        if (outcome.state === 'unavailable') {
          return Response.json({ error: 'UNAVAILABLE' }, { status: 503, headers });
        }
        const user = outcome.state === 'signed-in' ? outcome.user : null;
        return Response.json({ user }, { headers });
      }
      default:
        return new Response(null, { status: 404 });
    }
  },
};
```

Use canonical origins without trailing slashes. App and Accounts must have different hostnames, even during HTTPS integration tests. Set `timeoutMs` to change the private request deadline from its default of 5 seconds. The allowed range is 1 to 30,000 milliseconds.

## Browser sign-in and logout

Call the helper from a sign-in button. Show a retry option if it rejects. A signed-out visitor must choose to sign in, including after cancellation or app-only logout.

```ts
import { startAppSignIn } from '@aidenjang/auth-client/app-session';

await startAppSignIn('https://accounts.aidenjang.com');
```

The helper sends the current path, query and fragment to the app with a same-origin POST. Accounts receives only an opaque request handle in the browser. A short-lived HttpOnly cookie on the app holds the local destination and PKCE verifier. The callback validates state, checks that the browser's app session has not changed and clears that transaction. Success and cancellation return to the clean local destination. A failed or expired callback requires a new sign-in.

A server-rendered form can POST `returnTo` to `/auth/start` when browser policy permits the redirect and supplies a same-origin `Origin` header. A missing destination defaults to `/`. Keep the normalized local destination within 2,500 characters. Use the browser helper for pages with fragments. The app Worker can read the full destination. Keep it out of request logs and never log cookies, callback parameters, private service bodies or redirect targets. Rate-limit the start and callback handlers and preserve their cache and referrer policies.

To sign out of this app, POST to `/auth/logout` on the same origin. Wait for a successful response before changing the UI. A failed revocation leaves the cookie available for retry. Use a separate confirmed action at Accounts for signing out of connected apps on this browser.

## Protected resources

Call `resolve` on each protected request and again on privileged actions and reconnects for long-lived connections. Enforce origin checks on writes and apply app-specific ownership and authorization rules to the verified user ID. Keep responses private and uncached.

| Outcome       | Meaning                                                                                                                                                                                              |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `signed-in`   | Live app and parent session. The user has `id`, `email`, `displayName` and `emailVerified`.                                                                                                          |
| `signed-out`  | The app cookie is missing or Accounts explicitly rejected the session.                                                                                                                               |
| `unavailable` | Deny protected access and preserve local state. Check the binding and origin for `reason: 'invalid-client'`. Other failures, including malformed responses, throttling and timeouts, can be retried. |
