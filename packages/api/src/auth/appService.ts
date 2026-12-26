import { WorkerEntrypoint } from 'cloudflare:workers';
import { and, eq, gt, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { sessionClients, type SessionClient } from '../../../shared/sessionClients.js';
import { createDb } from '../db/client.js';
import { sessions, appGrants, appSessions, users } from '../db/schema.js';
import type { Env } from '../env.js';
import { beginGrant, exchangeGrant } from './appGrants.js';
import { hashToken } from './token.js';

const opaque = z.string().regex(/^[a-zA-Z0-9_-]{43}$/);
const grant = z.object({ clientId: z.string(), redirectUri: z.string(), state: opaque });
const begin = grant.extend({ codeChallenge: opaque }).strict();
const exchange = grant
  .extend({ code: opaque, codeVerifier: z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/) })
  .strict();
const credential = z.object({ clientId: z.string(), token: opaque }).strict();
const revocation = z
  .object({
    clientId: z.string(),
    token: opaque.optional(),
    pending: z.array(opaque).max(32).optional(),
  })
  .strict();
const reply = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  });
const invalid = () => reply({ error: 'INVALID_GRANT' }, 400);

// Only named service bindings can reach this handler. The entrypoint determines identity.
async function handle(env: Env, clientId: SessionClient, request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (
    url.origin !== 'https://accounts.internal' ||
    url.search ||
    request.method !== 'POST' ||
    request.headers.has('cookie') ||
    request.headers.has('origin') ||
    !request.headers.get('content-type')?.toLowerCase().startsWith('application/json')
  )
    return invalid();
  const params = await request.json<{ clientId?: unknown }>().catch(() => null);
  if (params?.clientId !== clientId) return reply({ error: 'INVALID_CLIENT' }, 403);
  const db = createDb(env);
  const redirectUri = sessionClients[clientId] + '/auth/callback';
  switch (url.pathname) {
    case '/begin': {
      const input = begin.safeParse(params);
      if (!input.success || input.data.redirectUri !== redirectUri) return invalid();
      return reply(await beginGrant(db, clientId, input.data));
    }
    case '/exchange': {
      const input = exchange.safeParse(params);
      if (!input.success || input.data.redirectUri !== redirectUri) return invalid();
      const child = await exchangeGrant(db, clientId, input.data);
      return child ? reply(child) : invalid();
    }
    case '/revoke': {
      const input = revocation.safeParse(params);
      if (!input.success) return invalid();
      const { token, pending = [] } = input.data;
      if (!token && !pending.length) return invalid();
      const match = and(
        eq(appSessions.clientId, clientId),
        or(
          token ? eq(appSessions.id, await hashToken(token)) : undefined,
          inArray(appSessions.challenge, pending),
        ),
      );
      const parents = db.select({ id: appSessions.parentId }).from(appSessions).where(match);
      // A racing callback either loses its grant or has its newly issued child revoked.
      await db.batch([
        db
          .delete(appGrants)
          .where(
            and(
              eq(appGrants.clientId, clientId),
              or(inArray(appGrants.parentId, parents), inArray(appGrants.challenge, pending)),
            ),
          ),
        db.delete(appSessions).where(match),
      ]);
      return reply({ ok: true });
    }
    case '/resolve': {
      const input = credential.safeParse(params);
      if (!input.success) return invalid();
      const match = and(
        eq(appSessions.id, await hashToken(input.data.token)),
        eq(appSessions.clientId, clientId),
      );
      const user = await db
        .select({
          id: users.id,
          email: users.email,
          emailVerified: users.emailVerified,
          displayName: users.displayName,
        })
        .from(appSessions)
        .innerJoin(sessions, eq(appSessions.parentId, sessions.id))
        .innerJoin(users, eq(users.id, sessions.userId))
        .where(
          and(
            match,
            eq(sessions.kind, 'central'),
            gt(sessions.expiresAt, sql`unixepoch()`),
            gt(appSessions.expiresAt, sql`unixepoch()`),
          ),
        )
        .get();
      return user ? reply({ user }) : reply({ error: 'INVALID_SESSION' }, 401);
    }
    default:
      return invalid();
  }
}

abstract class AppService extends WorkerEntrypoint<Env> {
  protected abstract readonly client: SessionClient;
  override async fetch(request: Request): Promise<Response> {
    try {
      return await handle(this.env, this.client, request);
    } catch {
      return reply({ error: 'UNAVAILABLE' }, 503);
    }
  }
}
export class WorthSessions extends AppService {
  protected readonly client = 'worth';
}
export class BloomnoteSessions extends AppService {
  protected readonly client = 'bloomnote';
}
export class MrrpSessions extends AppService {
  protected readonly client = 'mrrp';
}
export class OwewellSessions extends AppService {
  protected readonly client = 'owewell';
}
