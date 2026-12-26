import { and, eq, exists, gt, isNull, lt, sql } from 'drizzle-orm';
import { sessionClient, type SessionClient } from '../../../shared/sessionClients.js';
import { appGrants, appSessions, sessions } from '../db/schema.js';
import type { DB } from '../db/client.js';
import { base64url, generateToken, hashToken } from './token.js';

const now = sql`unixepoch()`;
const pending = (id: string) =>
  and(eq(appGrants.id, id), isNull(appGrants.codeId), gt(appGrants.expiresAt, now));

export async function beginGrant(
  db: DB,
  clientId: SessionClient,
  params: { state: string; codeChallenge: string; redirectUri: string },
) {
  const request = generateToken();
  await db.batch([
    db.delete(appGrants).where(lt(appGrants.expiresAt, now)),
    db.delete(appSessions).where(lt(appSessions.expiresAt, now)),
    db.insert(appGrants).values({
      id: await hashToken(request),
      clientId,
      redirectUri: params.redirectUri,
      state: params.state,
      challenge: params.codeChallenge,
      expiresAt: new Date(Date.now() + 600000),
    }),
  ]);
  return { request };
}

export async function readGrant(db: DB, request: string) {
  const row = await db
    .select()
    .from(appGrants)
    .where(pending(await hashToken(request)))
    .get();
  const origin = row && sessionClient(row.clientId);
  if (!row || !origin || row.redirectUri !== origin + '/auth/callback') return null;
  return { ...row, origin };
}

export async function decideGrant(
  db: DB,
  grant: NonNullable<Awaited<ReturnType<typeof readGrant>>>,
  owner: { token: string; userId: string } | null,
) {
  const target = new URL(grant.redirectUri);
  target.searchParams.set('state', grant.state);
  if (owner) {
    const code = generateToken();
    const parentId = await hashToken(owner.token);
    const active = db
      .select({ id: sessions.id })
      .from(sessions)
      .where(
        and(
          eq(sessions.id, parentId),
          eq(sessions.userId, owner.userId),
          eq(sessions.kind, 'central'),
          gt(sessions.expiresAt, now),
        ),
      );
    const [updated] = await db
      .update(appGrants)
      .set({ parentId, codeId: await hashToken(code), expiresAt: new Date(Date.now() + 60000) })
      .where(and(pending(grant.id), exists(active)))
      .returning({ id: appGrants.id });
    if (!updated) return null;
    target.searchParams.set('code', code);
  } else {
    const [removed] = await db
      .delete(appGrants)
      .where(pending(grant.id))
      .returning({ id: appGrants.id });
    if (!removed) return null;
    target.searchParams.set('error', 'access_denied');
  }
  return target.href;
}

export async function exchangeGrant(
  db: DB,
  clientId: SessionClient,
  params: { state: string; code: string; redirectUri: string; codeVerifier: string },
) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(params.codeVerifier),
  );
  const eligible = and(
    eq(appGrants.codeId, await hashToken(params.code)),
    eq(appGrants.state, params.state),
    eq(appGrants.clientId, clientId),
    eq(appGrants.redirectUri, params.redirectUri),
    eq(appGrants.challenge, base64url(new Uint8Array(digest))),
    gt(appGrants.expiresAt, now),
  );
  const token = generateToken();
  const id = await hashToken(token);
  // D1 serializes the insert-select and consumption. A replay selects zero rows.
  const source = db
    .select({
      challenge: appGrants.challenge,
      id: sql<string>`${id}`.as('id'),
      clientId: appGrants.clientId,
      parentId: sessions.id,
      createdAt: sql<Date>`unixepoch()`.as('created_at'),
      expiresAt: sessions.expiresAt,
    })
    .from(appGrants)
    .innerJoin(sessions, eq(appGrants.parentId, sessions.id))
    .where(and(eligible, eq(sessions.kind, 'central'), gt(sessions.expiresAt, now)));
  const [inserted] = await db.batch([
    db
      .insert(appSessions)
      .select(source)
      .onConflictDoUpdate({
        target: [appSessions.parentId, appSessions.clientId],
        set: {
          id,
          challenge: sql`excluded.challenge`,
          createdAt: now,
          expiresAt: sql`excluded.expires_at`,
        },
      })
      .returning({ expiresAt: appSessions.expiresAt }),
    db.delete(appGrants).where(eligible),
  ]);
  return inserted[0] ? { token, expiresAt: inserted[0].expiresAt.toISOString() } : null;
}
