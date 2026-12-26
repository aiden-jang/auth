import { and, eq, lt, sql } from 'drizzle-orm';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/server';
import type { DB } from '../db/client.js';
import { credentials, users, webauthnChallenges } from '../db/schema.js';

/*
 * Storage, policy and plumbing only. Verification is @simplewebauthn/server on purpose: a subtly wrong
 * assertion check produces a login that works perfectly and accepts forgeries.
 */

/** How long a started ceremony stays valid. */
const CHALLENGE_TTL_MS = 5 * 60 * 1000;

/** Cookie holding the id of the in-flight ceremony. Not the challenge: see webauthnChallenges. */
type Binding = { userId: string; sessionId: string };

export type PasskeyErrorCode =
  | 'NO_CHALLENGE'
  | 'CHALLENGE_EXPIRED'
  | 'VERIFICATION_FAILED'
  | 'UNKNOWN_CREDENTIAL'
  | 'ALREADY_REGISTERED'
  | 'NOT_FOUND'
  | 'COUNTER_REGRESSED';

export class PasskeyError extends Error {
  constructor(
    readonly code: PasskeyErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'PasskeyError';
  }
}

export interface RelyingParty {
  /** A credential is bound to this and unusable anywhere else. */
  id: string;
  /** Shown in the platform's own prompt, so a product name and not a hostname. */
  name: string;
  origin: string;
}

export function relyingParty(appUrl: string | undefined): RelyingParty {
  const url = new URL(appUrl ?? 'https://accounts.aidenjang.com');
  const id = url.hostname.endsWith('.aidenjang.com') ? 'aidenjang.com' : url.hostname;
  return { id, name: 'aidenjang', origin: url.origin };
}

/** Returns the id the cookie should carry. Also sweeps anything expired. */
async function stashChallenge(
  db: DB,
  challenge: string,
  purpose: 'register' | 'login' | 'reauth',
  binding?: Binding,
): Promise<string> {
  const id = crypto.randomUUID();
  await db.insert(webauthnChallenges).values({
    id,
    challenge,
    purpose,
    ...binding,
    expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS),
  });
  await db.delete(webauthnChallenges).where(lt(webauthnChallenges.expiresAt, new Date()));
  return id;
}

async function takeChallenge(
  db: DB,
  id: string | undefined,
  purpose: 'register' | 'login' | 'reauth',
  binding?: Binding,
) {
  const [row] = id
    ? await db.delete(webauthnChallenges).where(eq(webauthnChallenges.id, id)).returning()
    : [];
  if (
    !row ||
    row.purpose !== purpose ||
    row.userId !== (binding?.userId ?? null) ||
    row.sessionId !== (binding?.sessionId ?? null)
  )
    throw new PasskeyError('NO_CHALLENGE', 'That attempt expired. Try again.');
  if (!(row.expiresAt.getTime() > Date.now()))
    throw new PasskeyError('CHALLENGE_EXPIRED', 'That took a while. Try again.');
  return row.challenge;
}

export interface PasskeyView {
  id: string;
  label: string;
  backedUp: boolean;
  createdAt: string;
  lastUsedAt: string | null;
}

export async function listPasskeys(db: DB, userId: string): Promise<PasskeyView[]> {
  const rows = await db.select().from(credentials).where(eq(credentials.userId, userId));
  return rows
    .map((row) => ({
      id: row.id,
      label: row.label,
      backedUp: row.backedUp,
      createdAt: row.createdAt.toISOString(),
      lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function startRegistration(
  db: DB,
  rp: RelyingParty,
  user: { id: string; email: string; displayName: string },
  sessionId: string,
): Promise<{ options: PublicKeyCredentialCreationOptionsJSON; challengeId: string }> {
  const existing = await db.select().from(credentials).where(eq(credentials.userId, user.id));
  const options = await generateRegistrationOptions({
    rpName: rp.name,
    rpID: rp.id,
    userName: user.email,
    userDisplayName: user.displayName,
    // Or the same device makes a second, indistinguishable key with no way to tell them apart.
    excludeCredentials: existing.map((c) => ({ id: c.id })),
    authenticatorSelection: {
      // Discoverable: the promise is one tap without typing an email first.
      residentKey: 'required',
      userVerification: 'required',
    },
  });
  return {
    options,
    challengeId: await stashChallenge(db, options.challenge, 'register', {
      userId: user.id,
      sessionId,
    }),
  };
}

/** Returns the stored row so the caller can log and label it. */
export async function finishRegistration(
  db: DB,
  rp: RelyingParty,
  userId: string,
  response: RegistrationResponseJSON,
  challengeId: string | undefined,
  label: string,
  sessionId: string,
): Promise<PasskeyView> {
  const challenge = await takeChallenge(db, challengeId, 'register', { userId, sessionId });
  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.id,
      requireUserVerification: true,
    });
  } catch {
    throw new PasskeyError('VERIFICATION_FAILED', 'That passkey could not be verified.');
  }
  if (!verification.verified || !verification.registrationInfo) {
    throw new PasskeyError('VERIFICATION_FAILED', 'That passkey could not be verified.');
  }

  const { credential, credentialBackedUp } = verification.registrationInfo;
  const already = await db
    .select()
    .from(credentials)
    .where(eq(credentials.id, credential.id))
    .get();
  if (already)
    throw new PasskeyError('ALREADY_REGISTERED', 'That passkey is already on an account.');

  await db.insert(credentials).values({
    id: credential.id,
    userId,
    // base64: D1 columns are text, and this is a public key, not a secret.
    publicKey: Buffer.from(credential.publicKey).toString('base64'),
    counter: credential.counter,
    backedUp: credentialBackedUp,
    transports: credential.transports?.join(',') ?? null,
    label: label.trim().slice(0, 40) || 'Passkey',
  });

  const stored = await db.select().from(credentials).where(eq(credentials.id, credential.id)).get();
  if (!stored) throw new PasskeyError('NOT_FOUND', 'Could not read that passkey back.');
  return {
    id: stored.id,
    label: stored.label,
    backedUp: stored.backedUp,
    createdAt: stored.createdAt.toISOString(),
    lastUsedAt: null,
  };
}

/** No email and no `allowCredentials`, so the options are identical whether or not an account exists. */
export async function startLogin(
  db: DB,
  rp: RelyingParty,
  binding?: Binding,
): Promise<{ options: PublicKeyCredentialRequestOptionsJSON; challengeId: string }> {
  const allowed = binding
    ? await db
        .select({ id: credentials.id })
        .from(credentials)
        .where(eq(credentials.userId, binding.userId))
    : undefined;
  if (allowed?.length === 0) throw new PasskeyError('NOT_FOUND', 'No passkeys on this account.');
  const options = await generateAuthenticationOptions({
    rpID: rp.id,
    userVerification: binding ? 'required' : 'preferred',
    ...(allowed ? { allowCredentials: allowed } : {}),
  });
  return {
    options,
    challengeId: await stashChallenge(db, options.challenge, binding ? 'reauth' : 'login', binding),
  };
}

export interface PasskeyLogin {
  userVerified: boolean;
  userId: string;
  email: string;
  label: string;
}

/** Finish a sign-in. Resolves the credential to its owner, or throws. */
export async function finishLogin(
  db: DB,
  rp: RelyingParty,
  response: AuthenticationResponseJSON,
  challengeId: string | undefined,
  binding?: Binding,
): Promise<PasskeyLogin> {
  const challenge = await takeChallenge(db, challengeId, binding ? 'reauth' : 'login', binding);

  const row = await db.select().from(credentials).where(eq(credentials.id, response.id)).get();
  if (!row || (binding && binding.userId !== row.userId))
    throw new PasskeyError('UNKNOWN_CREDENTIAL', 'That passkey is not registered here.');

  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.id,
      credential: {
        id: row.id,
        publicKey: new Uint8Array(Buffer.from(row.publicKey, 'base64')),
        counter: row.counter,
        ...(row.transports ? { transports: row.transports.split(',') as never } : {}),
      },
      requireUserVerification: !!binding,
    });
  } catch {
    throw new PasskeyError('VERIFICATION_FAILED', 'That passkey could not be verified.');
  }
  if (!verification.verified)
    throw new PasskeyError('VERIFICATION_FAILED', 'That passkey could not be verified.');

  // Cloning check, and only when the stored counter is above zero: Apple's authenticators always
  // report zero, so treating that as a regression locks out most real passkeys.
  const next = verification.authenticationInfo.newCounter;
  if (row.counter > 0 && next <= row.counter) {
    throw new PasskeyError(
      'COUNTER_REGRESSED',
      'That passkey looks like a copy. Use another way in.',
    );
  }

  const [updated] = await db
    .update(credentials)
    .set({
      counter: next,
      lastUsedAt: new Date(),
      backedUp: verification.authenticationInfo.credentialBackedUp,
    })
    .where(and(eq(credentials.id, row.id), eq(credentials.counter, row.counter)))
    .returning({ id: credentials.id });
  if (!updated) throw new PasskeyError('VERIFICATION_FAILED', 'Please start again.');

  const owner = await db
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, row.userId))
    .get();
  if (!owner) throw new PasskeyError('UNKNOWN_CREDENTIAL', 'That passkey is not registered here.');
  return {
    userVerified: verification.authenticationInfo.userVerified,
    userId: row.userId,
    email: owner.email,
    label: row.label,
  };
}

export async function renamePasskey(
  db: DB,
  userId: string,
  id: string,
  label: string,
): Promise<void> {
  const clean = label.trim().slice(0, 40);
  if (!clean) throw new PasskeyError('NOT_FOUND', 'Give it a name.');
  const row = await db
    .select({ id: credentials.id })
    .from(credentials)
    .where(and(eq(credentials.id, id), eq(credentials.userId, userId)))
    .get();
  if (!row) throw new PasskeyError('NOT_FOUND', 'That passkey is already gone.');
  await db.update(credentials).set({ label: clean }).where(eq(credentials.id, id));
}

export async function deletePasskey(db: DB, userId: string, id: string): Promise<void> {
  const [removed] = await db
    .delete(credentials)
    .where(
      and(
        eq(credentials.userId, userId),
        eq(credentials.id, id),
        sql`(exists(select 1 from users where id = ${userId} and (password_hash is not null or google_id is not null)) or exists(select 1 from credentials where user_id = ${userId} and id <> ${id}))`,
      ),
    )
    .returning({ id: credentials.id });
  if (!removed)
    throw new PasskeyError('NOT_FOUND', 'Passkey unavailable. Keep at least one sign-in method.');
}
