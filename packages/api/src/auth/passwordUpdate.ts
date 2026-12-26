import { and, eq, exists, gt, isNull, lte, sql } from 'drizzle-orm';
import type { DB } from '../db/client.js';
import { authTokens, sessions, users } from '../db/schema.js';
import { hashToken } from './token.js';
import { hashPassword } from './password.js';

type Proof = { reset: string } | { userId: string; session: string; previous: string | null };

export async function replacePassword(
  db: DB,
  proof: Proof,
  password: string,
  cost: string | undefined,
) {
  const grant =
    'reset' in proof
      ? and(
          eq(authTokens.id, await hashToken(proof.reset)),
          eq(authTokens.purpose, 'reset'),
          gt(authTokens.expiresAt, sql`unixepoch()`),
        )
      : undefined;
  const account =
    'reset' in proof
      ? await db
          .select({ id: authTokens.userId, adding: sql<number>`${users.passwordHash} is null` })
          .from(authTokens)
          .innerJoin(users, eq(users.id, authTokens.userId))
          .where(grant)
          .get()
      : { id: proof.userId, adding: proof.previous === null };
  const userId = account?.id;
  if (!userId) {
    if ('reset' in proof)
      await db
        .delete(authTokens)
        .where(
          and(
            eq(authTokens.id, await hashToken(proof.reset)),
            eq(authTokens.purpose, 'reset'),
            lte(authTokens.expiresAt, sql`unixepoch()`),
          ),
        );
    return;
  }
  const passwordHash = await hashPassword(password, cost);
  const now = new Date();
  const eligible =
    'reset' in proof
      ? and(
          eq(users.id, userId),
          exists(
            db
              .select({ id: authTokens.id })
              .from(authTokens)
              .where(and(grant, eq(authTokens.userId, userId))),
          ),
        )
      : and(
          eq(users.id, proof.userId),
          proof.previous === null
            ? isNull(users.passwordHash)
            : eq(users.passwordHash, proof.previous),
          exists(
            db
              .select({ id: sessions.id })
              .from(sessions)
              .where(
                and(
                  eq(sessions.id, await hashToken(proof.session)),
                  eq(sessions.userId, proof.userId),
                  eq(sessions.kind, 'central'),
                  gt(sessions.expiresAt, sql`unixepoch()`),
                ),
              ),
          ),
        );
  // The fresh salted hash identifies the winning update even when a losing batch affects zero rows.
  const winner = db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, userId), eq(users.passwordHash, passwordHash)));
  const [changed] = await db.batch([
    db
      .update(users)
      .set({ passwordHash, updatedAt: now, ...('reset' in proof ? { emailVerified: true } : {}) })
      .where(eligible)
      .returning({ id: users.id, email: users.email }),
    db.delete(sessions).where(eq(sessions.userId, winner)),
    db
      .delete(authTokens)
      .where(and(eq(authTokens.userId, winner), eq(authTokens.purpose, 'reset'))),
  ]);
  return changed[0] && { ...changed[0], passwordHash, adding: !!account?.adding };
}
