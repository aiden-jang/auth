/* global URL, Request, Response */
// Only Playwright's local Wrangler command loads this entrypoint.
import accounts, { WorthSessions, BloomnoteSessions } from '../src/index.ts';
import { createAppSession } from '../../client/src/app-session.ts';
export { RateLimiter } from '../src/index.ts';

const accountsOrigin = 'https://accounts.aidenjang.com';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const fixture = /^\/__fixture\/(accounts|worth|bloomnote)(\/.*)$/.exec(url.pathname);
    if (!fixture) return accounts.fetch(request, env, ctx);
    const [, clientId, path] = fixture;
    const appOrigin = 'https://' + clientId + '.aidenjang.com';
    const req = new Request(appOrigin + path + url.search, request);
    const bindings = {
      ...env,
      APP_URL: accountsOrigin,
      COOKIE_DOMAIN: '.aidenjang.com',
      LEGACY_SESSIONS: 'retired',
      TURNSTILE_SECRET: '',
      RESEND_API_KEY: '',
    };
    if (clientId === 'accounts') return accounts.fetch(req, bindings, ctx);
    const Service = clientId === 'worth' ? WorthSessions : BloomnoteSessions;
    const sessions = createAppSession({
      clientId,
      appOrigin,
      accountsOrigin,
      service: new Service(ctx, bindings),
    });
    if (path === '/auth/start') return sessions.start(req);
    if (path === '/auth/callback') return sessions.callback(req);
    if (path === '/auth/logout') return sessions.logout(req);
    return new Response((await sessions.resolve(req)).state, {
      headers: {
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        'Content-Type': 'text/html',
      },
    });
  },
};
