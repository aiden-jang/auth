import type { Env } from '../env.js';

export function accountsOrigins(env: Env, requestUrl: string): Set<string> {
  const origins = new Set([new URL(env.APP_URL ?? requestUrl).origin]);
  // Wrangler strips port 34100 from both the request URL and its matching Origin.
  const served = new URL(requestUrl).origin;
  if (
    env.APP_URL === 'http://localhost:34110' &&
    (served === 'http://localhost:34100' || served === 'http://localhost')
  )
    origins.add(served);
  return origins;
}

export function authOrigins(env: Env, requestUrl: string): Set<string> {
  const origins = accountsOrigins(env, requestUrl);
  origins.add(new URL(requestUrl).origin);
  for (const origin of env.CORS_ORIGINS?.split(',') ?? []) {
    if (origin.trim()) origins.add(origin.trim());
  }
  return origins;
}
