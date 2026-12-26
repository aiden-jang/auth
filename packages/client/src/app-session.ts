import {
  AuthorizationResponseError,
  calculatePKCECodeChallenge,
  generateRandomCodeVerifier,
  generateRandomState,
  validateAuthResponse,
} from 'oauth4webapi';
import type { AuthUser } from './index.js';
import { type AccountsService, backChannel, identity, opaque, record } from './session-service.js';

export interface AppSessionOptions {
  clientId: string;
  appOrigin: string;
  accountsOrigin: string;
  service: AccountsService;
  timeoutMs?: number;
}

export type AppSessionOutcome =
  | { state: 'signed-in'; user: AuthUser }
  | { state: 'signed-out' }
  | { state: 'unavailable'; reason: 'unavailable' | 'invalid-client' };

const flowSeconds = 600;
const sessionLimit = 30 * 24 * 60 * 60 * 1000;
const flags = '; Path=/; Secure; HttpOnly; SameSite=Lax';
const expired = (name: string) => name + '=; Max-Age=0' + flags;
const safety = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };
const failure = (status: number, error: string) =>
  Response.json({ error }, { status, headers: safety });
const unavailable = () => failure(503, 'UNAVAILABLE');
const invalid = () => failure(400, 'INVALID_GRANT');

function refused(reason: string) {
  if (reason === 'invalid-client') return failure(403, 'INVALID_CLIENT');
  if (reason === 'invalid-grant') return invalid();
  return unavailable();
}

function redirect(location: string) {
  return new Response(null, { status: 303, headers: { ...safety, Location: location } });
}

function cookie(request: Request, name: string): string | undefined | null {
  const header = request.headers.get('cookie');
  if (!header?.includes(name)) return;
  if (header.includes(',')) return null;
  let value: string | undefined;
  for (const pair of header.split(';')) {
    const i = pair.indexOf('=');
    if ((i < 0 ? pair : pair.slice(0, i)).trim() !== name) continue;
    if (i < 0 || value !== undefined) return null;
    value = pair.slice(i + 1).trim();
  }
  return value;
}

function destination(value: unknown, appOrigin: string): string | null {
  if (
    typeof value !== 'string' ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\') ||
    /\p{Cc}/u.test(value)
  )
    return null;
  const url = new URL(value, appOrigin);
  if (
    url.origin !== appOrigin ||
    url.pathname.startsWith('//') ||
    /^\/auth\/(start|callback|logout)\/?$/.test(url.pathname)
  )
    return null;
  return url.href.slice(appOrigin.length);
}

async function readDestination(request: Request, origin: string) {
  if (!request.body) return '/';
  const type = request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  try {
    // A return path fits in a single cookie. Bound chunked bodies before parsing.
    const reader = request.body.getReader();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let size = 0;
    let body = '';
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > 16384) {
        await reader.cancel();
        return null;
      }
      body += decoder.decode(chunk.value, { stream: true });
    }
    body += decoder.decode();
    if (type === 'application/json') {
      const data: unknown = JSON.parse(body);
      return record(data) ? destination('returnTo' in data ? data.returnTo : '/', origin) : null;
    }
    if (type === 'application/x-www-form-urlencoded') {
      const paths = new URLSearchParams(body).getAll('returnTo');
      return paths.length > 1 ? null : destination(paths[0] ?? '/', origin);
    }
  } catch {
    return null;
  }
  return null;
}

// Bind a pending sign-in to the app session that was present when it started.
async function priorSession(value: string | undefined | null) {
  if (value === undefined) return '-';
  if (!opaque(value)) return null;
  return calculatePKCECodeChallenge(value);
}

export function createAppSession(options: AppSessionOptions) {
  const { clientId, appOrigin, accountsOrigin, service, timeoutMs = 5000 } = options;
  if (
    !/^[a-z][a-z0-9-]{0,62}$/.test(clientId) ||
    [appOrigin, accountsOrigin].some(
      (origin) => !origin.startsWith('https://') || new URL(origin).origin !== origin,
    ) ||
    new URL(appOrigin).hostname === new URL(accountsOrigin).hostname ||
    !Number.isInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > 30000
  )
    throw new TypeError('Invalid app session configuration');

  const call = backChannel(clientId, service, timeoutMs);
  const name = '__Host-' + clientId + '-session';
  const prefix = '__Host-' + clientId + '-login-';
  const redirectUri = appOrigin + '/auth/callback';

  function guard(request: Request, path: string, method = 'POST') {
    const url = new URL(request.url);
    if (
      url.origin !== appOrigin ||
      url.pathname !== path ||
      url.hash ||
      (method === 'POST' && url.search)
    )
      return failure(400, 'INVALID_REQUEST');
    if (request.method !== method) return failure(405, 'METHOD_NOT_ALLOWED');
    if (method === 'POST' && request.headers.get('origin') !== appOrigin)
      return failure(403, 'ORIGIN_NOT_ALLOWED');
    return null;
  }

  async function start(request: Request): Promise<Response> {
    const blocked = guard(request, '/auth/start');
    if (blocked) return blocked;
    const path = await readDestination(request, appOrigin);
    if (!path || path.length > 2500) return failure(400, 'INVALID_RETURN_TO');
    const prior = await priorSession(cookie(request, name));
    if (!prior) return failure(400, 'INVALID_COOKIE');
    const state = generateRandomState();
    const verifier = generateRandomCodeVerifier();
    const codeChallenge = await calculatePKCECodeChallenge(verifier);
    const result = await call('begin', { redirectUri, state, codeChallenge });
    if (!result.ok) return refused(result.reason);
    if (!opaque(result.data.request)) return unavailable();

    const response =
      request.headers.get('accept') === 'application/json'
        ? Response.json({ request: result.data.request }, { headers: safety })
        : redirect(accountsOrigin + '/authorize?request=' + result.data.request);
    const expires = Date.now() + flowSeconds * 1000;
    const value = [state, verifier, expires, prior, btoa(path)].join('.');
    response.headers.append(
      'Set-Cookie',
      prefix + state + '=' + value + '; Max-Age=' + flowSeconds + flags,
    );
    return response;
  }

  async function finish(
    request: Request,
    params: URLSearchParams,
    flow: string,
  ): Promise<Response> {
    const pieces = flow.split('.');
    const [state, codeVerifier, expiry, prior, encoded] = pieces;
    const remaining = Number(expiry) - Date.now();
    if (
      pieces.length !== 5 ||
      !opaque(state) ||
      !opaque(codeVerifier) ||
      !encoded ||
      !(remaining > 0 && remaining <= flowSeconds * 1000) ||
      prior !== (await priorSession(cookie(request, name)))
    )
      return invalid();
    let path: string | null;
    try {
      path = destination(atob(encoded), appOrigin);
    } catch {
      return invalid();
    }
    if (!path || path.length > 2500) return invalid();
    if (params.size !== 2) return invalid();
    try {
      validateAuthResponse({ issuer: accountsOrigin }, { client_id: clientId }, params, state);
    } catch (error) {
      if (error instanceof AuthorizationResponseError && error.error === 'access_denied')
        return redirect(appOrigin + path);
      return invalid();
    }

    const code = params.get('code');
    if (!opaque(code)) return invalid();
    const result = await call('exchange', { redirectUri, state, code, codeVerifier });
    if (!result.ok) return refused(result.reason);
    const { token, expiresAt } = result.data;
    if (!opaque(token) || typeof expiresAt !== 'string') return unavailable();
    const expires = new Date(expiresAt);
    const now = Date.now();
    if (
      !(expires.getTime() > now) ||
      expires.getTime() > now + sessionLimit ||
      expires.toISOString() !== expiresAt
    )
      return unavailable();
    const response = redirect(appOrigin + path);
    response.headers.append(
      'Set-Cookie',
      name + '=' + token + '; Expires=' + expires.toUTCString() + flags,
    );
    return response;
  }

  async function callback(request: Request): Promise<Response> {
    const blocked = guard(request, '/auth/callback', 'GET');
    if (blocked) return blocked;
    const params = new URL(request.url).searchParams;
    const state = params.get('state');
    if (!opaque(state) || params.getAll('state').length !== 1) return invalid();
    const flowName = prefix + state;
    const flow = cookie(request, flowName);
    const response = flow ? await finish(request, params, flow) : invalid();
    response.headers.append('Set-Cookie', expired(flowName));
    return response;
  }

  async function resolve(request: Request): Promise<AppSessionOutcome> {
    if (new URL(request.url).origin !== appOrigin)
      return { state: 'unavailable', reason: 'invalid-client' };
    const token = cookie(request, name);
    if (token === undefined) return { state: 'signed-out' };
    if (opaque(token)) {
      const result = await call('resolve', { token });
      if (result.ok) {
        const user = identity(result.data.user);
        if (user) return { state: 'signed-in', user };
      } else if (result.reason === 'invalid-session') return { state: 'signed-out' };
      else if (result.reason === 'invalid-client')
        return { state: 'unavailable', reason: 'invalid-client' };
    }
    return { state: 'unavailable', reason: 'unavailable' };
  }

  async function logout(request: Request): Promise<Response> {
    const blocked = guard(request, '/auth/logout');
    if (blocked) return blocked;
    const token = cookie(request, name);
    if (token !== undefined && !opaque(token)) return failure(400, 'INVALID_COOKIE');
    const names = new Set<string>();
    const verifiers = new Set<string>();
    for (const pair of request.headers.get('cookie')?.split(';') ?? []) {
      const [key, value] = pair.trim().split('=', 2);
      if (!key?.startsWith(prefix) || !opaque(key.slice(prefix.length))) continue;
      names.add(key);
      const [state, verifier] = value?.split('.') ?? [];
      if (state === key.slice(prefix.length) && opaque(verifier)) verifiers.add(verifier);
    }

    // Revoke pending grants too, even before the app has its first session.
    const flows = [...verifiers];
    for (let i = 0; i < flows.length || (i === 0 && token); i += 32) {
      const pending = await Promise.all(flows.slice(i, i + 32).map(calculatePKCECodeChallenge));
      const result = await call('revoke', {
        ...(token && { token }),
        ...(pending.length && { pending }),
      });
      if (!result.ok) {
        if (pending.length || result.reason !== 'invalid-session') return refused(result.reason);
      } else if (result.data.ok !== true) return unavailable();
    }
    const response = Response.json({ ok: true }, { headers: safety });
    response.headers.append('Set-Cookie', expired(name));
    for (const flowName of names) response.headers.append('Set-Cookie', expired(flowName));
    return response;
  }

  return { start, callback, resolve, logout };
}

/** Invoke on explicit user action. Only the browser can see the fragment. */
export async function startAppSignIn(
  accountsOrigin = 'https://accounts.aidenjang.com',
  returnTo?: string,
): Promise<void> {
  if (!accountsOrigin.startsWith('https://') || new URL(accountsOrigin).origin !== accountsOrigin)
    throw new TypeError('Invalid Accounts origin');
  const { origin, pathname, search, hash } = window.location;
  const local = destination(returnTo ?? pathname + search + hash, origin);
  if (!local) throw new TypeError('Invalid local destination');
  const response = await fetch(origin + '/auth/start', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ returnTo: local }),
    redirect: 'error',
    referrerPolicy: 'origin',
  });
  const result: unknown = response.status === 200 ? await response.json() : null;
  if (!record(result) || !opaque(result.request)) throw new Error('Cannot start app sign-in');
  const link = document.createElement('a');
  link.href = accountsOrigin + '/authorize?request=' + result.request;
  link.rel = 'noreferrer';
  link.target = '_self';
  link.click();
}
