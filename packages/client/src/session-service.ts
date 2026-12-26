import type { AuthUser } from './index.js';

export interface AccountsService {
  fetch(request: Request): Promise<Response>;
}

type Operation = 'begin' | 'exchange' | 'resolve' | 'revoke';
type Result =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; reason: 'invalid-client' | 'invalid-session' | 'invalid-grant' | 'unavailable' };

export const opaque = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);

export const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function identity(value: unknown): AuthUser | null {
  if (!record(value)) return null;
  const { id, email, emailVerified, displayName } = value;
  if (
    typeof id !== 'string' ||
    !id.trim() ||
    typeof email !== 'string' ||
    !email.trim() ||
    typeof emailVerified !== 'boolean' ||
    typeof displayName !== 'string' ||
    !displayName.trim()
  )
    return null;
  return { id, email, emailVerified, displayName };
}

export function backChannel(clientId: string, service: AccountsService, timeoutMs: number) {
  return async (
    operation: Operation,
    fields: Record<string, string | string[]>,
  ): Promise<Result> => {
    if (!service || typeof service.fetch !== 'function')
      return { ok: false, reason: 'invalid-client' };
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<Result>((resolve) => {
      timer = setTimeout(() => {
        resolve({ ok: false, reason: 'unavailable' });
        abort.abort();
      }, timeoutMs);
    });

    async function call(): Promise<Result> {
      const response = await service.fetch(
        new Request('https://accounts.internal/' + operation, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...fields, clientId }),
          redirect: 'manual',
          signal: abort.signal,
        }),
      );
      const data: unknown = await response.json();
      if (!record(data)) return { ok: false, reason: 'unavailable' };
      if (response.status === 200 && !('error' in data)) return { ok: true, data };
      if (response.status === 403 && data.error === 'INVALID_CLIENT')
        return { ok: false, reason: 'invalid-client' };
      if (response.status === 401 && data.error === 'INVALID_SESSION')
        return { ok: false, reason: 'invalid-session' };
      if (response.status === 400 && data.error === 'INVALID_GRANT')
        return { ok: false, reason: 'invalid-grant' };
      return { ok: false, reason: 'unavailable' };
    }

    try {
      // Some binding implementations ignore AbortSignal. Bound the body read as well.
      return await Promise.race([call(), deadline]);
    } catch {
      return { ok: false, reason: 'unavailable' };
    } finally {
      clearTimeout(timer);
    }
  };
}
