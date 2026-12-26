import { and, eq } from 'drizzle-orm';
import type { DB } from '../db/client.js';
import { sessions } from '../db/schema.js';
import { hashToken } from './token.js';

/* Closes a takeover chain: from a stolen cookie, set a password on a Google-only account, then cut
   the owner's Google link. Neither rule was wrong alone. */

/** Not extended by activity: a window since you last proved who you are, not since you last clicked. */
export const SUDO_WINDOW_MS = 10 * 60 * 1000;

export async function reauthAgeMs(db: DB, token: string): Promise<number | null> {
  const id = await hashToken(token);
  let row:
    | {
        reauthAt: Date | null;
        proofMethod: string | null;
        userVerified: boolean | null;
        expiresAt: Date;
      }
    | undefined;
  try {
    row = await db
      .select({
        reauthAt: sessions.reauthAt,
        proofMethod: sessions.proofMethod,
        userVerified: sessions.userVerified,
        expiresAt: sessions.expiresAt,
      })
      .from(sessions)
      .where(and(eq(sessions.id, id), eq(sessions.kind, 'central')))
      .get();
  } catch (error) {
    /*
     * Never take the service down over the freshness read. Shipping `reauth_at` ahead of its
     * migration did exactly that: nobody could sign in and /auth/me 500d for every app.
     *
     * Null means "cannot vouch for this session", so sensitive actions ask again and the rest keeps
     * working. A missing column may throw here or return junk, hence the finite check below too.
     */
    console.error('[step-up] freshness read failed, treating session as unproven:', error);
    return null;
  }
  if (
    !row?.reauthAt ||
    !row.userVerified ||
    !row.proofMethod ||
    !['password', 'google', 'passkey'].includes(row.proofMethod) ||
    !(row.expiresAt.getTime() > Date.now())
  )
    return null;
  const age = Date.now() - row.reauthAt.getTime();
  return Number.isFinite(age) && age >= 0 ? age : null;
}

/** Unknown sessions are never fresh. */
export async function isFresh(db: DB, token: string): Promise<boolean> {
  const age = await reauthAgeMs(db, token);
  return age !== null && age < SUDO_WINDOW_MS;
}

/** Record that this session just proved itself. */
export async function stampReauth(
  db: DB,
  token: string,
  proofMethod: 'password' | 'passkey' | 'google' = 'password',
  at = new Date(),
): Promise<void> {
  const id = await hashToken(token);
  await db
    .update(sessions)
    .set({ reauthAt: at, proofMethod, userVerified: true })
    .where(and(eq(sessions.id, id), eq(sessions.kind, 'central')));
}

/** When the current sudo window closes, for the UI to count down against. Null if not fresh. */
export async function sudoUntil(db: DB, token: string): Promise<Date | null> {
  const age = await reauthAgeMs(db, token);
  if (age === null || age >= SUDO_WINDOW_MS) return null;
  return new Date(Date.now() + (SUDO_WINDOW_MS - age));
}
