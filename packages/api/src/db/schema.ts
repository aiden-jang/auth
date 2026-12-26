import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

// Shared identity: one account per person across every app. App-specific data lives in each app's
// own D1, never here.
export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  // Stored already lowercased + trimmed by the app layer.
  email: text('email').notNull().unique(),
  // Null for accounts created via an OAuth provider (Google), which have no password.
  passwordHash: text('password_hash'),
  // Google account id (the OIDC `sub`), when the user linked/created via Google.
  googleId: text('google_id').unique(),
  displayName: text('display_name').notNull(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
});

// One-time tokens for password reset and email verification. `id` = SHA-256 of the raw
// token (raw token only in the emailed link); `purpose` is 'reset' or 'verify'.
export const authTokens = sqliteTable('auth_tokens', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  purpose: text('purpose').notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
});

// `id` holds the SHA-256 hash of the session token; the raw token lives only in the
// user's cookie, so a DB leak never hands out live sessions.
export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .notNull()
      .default(sql`(unixepoch())`),
    // Session metadata for the "active devices" list. Parsed device label (not the raw UA) and a
    // coarse city/country from Cloudflare's edge (not the raw IP); nullable for pre-existing rows.
    kind: text('kind', { enum: ['legacy', 'central'] })
      .notNull()
      .default('legacy'),
    legacyId: text('legacy_id'),
    device: text('device'),
    location: text('location'),
    lastSeenAt: integer('last_seen_at', { mode: 'timestamp' }),
    proofMethod: text('proof_method', { enum: ['password', 'google', 'passkey'] }),
    userVerified: integer('user_verified', { mode: 'boolean' }),
    reauthAt: integer('reauth_at', { mode: 'timestamp' }),
  },
  (table) => [
    index('sessions_user_expiry_idx').on(table.userId, table.expiresAt),
    uniqueIndex('sessions_legacy_idx').on(table.legacyId),
  ],
);

// A short, human-readable audit trail for the account page. It deliberately stores only a parsed
// device label and coarse edge location, never an IP address or full user-agent.
export const securityEvents = sqliteTable('security_events', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  type: text('type').notNull(),
  // How they got in, on a 'signed_in' row. Null on other event types and on older sign-ins.
  method: text('method'),
  device: text('device'),
  location: text('location'),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
});

/* `id` is the authenticator's credential id (base64url), which is what a login response looks up by. */
export const credentials = sqliteTable('credentials', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  publicKey: text('public_key').notNull(),
  // Cloning detection only. Apple's authenticators always report zero, so only a decrease from a
  // non-zero counter is suspicious.
  counter: integer('counter').notNull().default(0),
  /** Synced to a provider's cloud, so losing the device does not lose the key. */
  backedUp: integer('backed_up', { mode: 'boolean' }).notNull().default(false),
  /** 'internal', 'hybrid', 'usb'... for a real label rather than a guess. */
  transports: text('transports'),
  /** Editable: "iPhone" beats a base64 blob when deciding which key to remove. */
  label: text('label').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
  lastUsedAt: integer('last_used_at', { mode: 'timestamp' }),
});

/*
 * Server-side, not a cookie: a challenge is single-use, and the row is deleted on consumption. A
 * cookie holding the challenge would be replayable until it expired. `userId` is null for a sign-in.
 */
export const webauthnChallenges = sqliteTable('webauthn_challenges', {
  id: text('id').primaryKey(),
  userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
  purpose: text('purpose', { enum: ['register', 'login', 'reauth'] }),
  sessionId: text('session_id'),
  challenge: text('challenge').notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
});

export const googleTransactions = sqliteTable(
  'google_transactions',
  {
    id: text('id').primaryKey(),
    purpose: text('purpose', { enum: ['login', 'link', 'reauth'] }).notNull(),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
    sessionId: text('session_id').references(() => sessions.id, { onDelete: 'cascade' }),
    nonce: text('nonce').notNull(),
    destination: text('destination').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  },
  (table) => [index('google_expiry_idx').on(table.expiresAt)],
);

// A pending request becomes a single-use code on explicit approval. The raw request and code never enter D1.
export const appGrants = sqliteTable(
  'app_grants',
  {
    id: text('id').primaryKey(),
    clientId: text('client_id').notNull(),
    redirectUri: text('redirect_uri').notNull(),
    state: text('state').notNull(),
    challenge: text('challenge').notNull(),
    parentId: text('parent_id').references(() => sessions.id, { onDelete: 'cascade' }),
    codeId: text('code_id'),
    expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  },
  (table) => [
    index('grant_challenge_idx').on(table.challenge),
    uniqueIndex('grant_code_idx').on(table.codeId),
    index('grant_parent_idx').on(table.parentId),
    index('grant_expiry_idx').on(table.expiresAt),
  ],
);

export const appSessions = sqliteTable(
  'app_sessions',
  {
    challenge: text('challenge').notNull(),
    id: text('id').primaryKey(),
    clientId: text('client_id').notNull(),
    parentId: text('parent_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .notNull()
      .default(sql`(unixepoch())`),
    expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
  },
  (table) => [
    index('app_challenge_idx').on(table.challenge),
    uniqueIndex('app_parent_client_idx').on(table.parentId, table.clientId),
    index('app_expiry_idx').on(table.expiresAt),
  ],
);
