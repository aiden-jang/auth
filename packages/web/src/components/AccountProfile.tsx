import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useReturnFocus } from '../lib/useReturnFocus';
import { ApiError, authApi, type AuthUser } from '../lib/api';
import { AccountIcon } from './AccountIcon';

type ProfileProps = {
  user: AuthUser;
  onUserChange: (change: Partial<Pick<AuthUser, 'displayName' | 'emailVerified'>>) => void;
  verificationReturnTo: string | null;
};

const nameLimit = 80;

function DisplayName({
  user,
  onUserChange,
}: Pick<ProfileProps, 'user' | 'onUserChange'>): ReactNode {
  const [status, setStatus] = useState<'editing' | 'saving' | 'saved' | null>(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const saving = status === 'saving';
  const editing = status === 'editing' || saving;
  const editName = useRef<HTMLButtonElement>(null);
  useReturnFocus(editing, () => editName.current);

  useEffect(() => {
    if (status !== 'saved') return;
    const timer = window.setTimeout(() => setStatus(null), 3000);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function saveName(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (saving) return;
    const next = draft.trim();
    if (!next) {
      setError('Enter a display name.');
      event.currentTarget.querySelector('input')?.focus();
      return;
    }
    if (next === user.displayName) {
      setStatus(null);
      return;
    }
    setStatus('saving');
    setError(null);
    try {
      const result = await authApi.updateProfile(next);
      onUserChange({ displayName: result.user.displayName });
      setStatus('saved');
    } catch (err) {
      setStatus('editing');
      setError(err instanceof Error ? err.message : 'Could not save your name.');
    }
  }

  if (!editing) {
    return (
      <div className="detail">
        <span className="mark">
          <AccountIcon kind="profile" />
        </span>
        <dl>
          <dt className="key">
            Display name
            {status === 'saved' && (
              <span className="badge" role="status">
                <AccountIcon kind="check" />
                Saved
              </span>
            )}
          </dt>
          <dd className="value">{user.displayName}</dd>
        </dl>
        <button
          type="button"
          ref={editName}
          className="detail-action row-action"
          onClick={() => {
            setDraft(user.displayName);
            setError(null);
            setStatus('editing');
          }}
        >
          <AccountIcon kind="edit" />
          Edit
        </button>
      </div>
    );
  }

  return (
    <form className="edit-form" onSubmit={(event) => void saveName(event)}>
      <span className="mark">
        <AccountIcon kind="profile" />
      </span>
      <div>
        <div className="key edit-label">
          <label htmlFor="profile-name">Display name</label>
          <span id="profile-name-count">
            {draft.length} / {nameLimit}
          </span>
        </div>
        <input
          id="profile-name"
          name="displayName"
          className={error ? 'box invalid' : saving ? 'box muted' : 'box'}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            setError(null);
          }}
          readOnly={saving}
          maxLength={nameLimit}
          autoComplete="off"
          autoFocus
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'profile-name-error profile-name-count' : 'profile-name-count'}
        />
        {error && (
          <p id="profile-name-error" className="invalid-text" role="alert">
            <AccountIcon kind="error" />
            {error}
          </p>
        )}
      </div>
      <div className="actions">
        <button
          type="button"
          className="detail-action"
          disabled={saving}
          onClick={() => setStatus(null)}
        >
          Cancel
        </button>
        <button
          type="submit"
          className={saving ? 'detail-action waiting' : 'detail-action primary'}
          disabled={saving}
          aria-live="polite"
        >
          <AccountIcon kind={saving ? 'spin' : 'tick'} />
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  );
}

function Verification({ user, onUserChange, verificationReturnTo }: ProfileProps): ReactNode {
  const [status, setStatus] = useState<'sending' | 'sent' | 'already-verified' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sending = status === 'sending';

  useEffect(() => {
    if (status !== 'sent') return;
    const timer = window.setTimeout(() => setStatus(null), 3000);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function resendVerification(): Promise<void> {
    if (status !== null) return;
    setStatus('sending');
    setError(null);
    try {
      const result = await authApi.resendVerification(verificationReturnTo);
      if (result.alreadyVerified) {
        onUserChange({ emailVerified: true });
        setStatus('already-verified');
      } else {
        setStatus('sent');
      }
    } catch (err) {
      setStatus(null);
      setError(
        err instanceof Error && !(err instanceof ApiError && err.status === 503)
          ? err.message
          : 'Couldn’t send the link. Try again shortly.',
      );
    }
  }

  if (status === 'sent' || status === 'already-verified') {
    return (
      <div className="message success" role="status">
        <AccountIcon kind="check" />
        <span>
          {status === 'sent'
            ? 'Link sent. Check your inbox to verify this address.'
            : 'Your email is already verified.'}
        </span>
      </div>
    );
  }
  if (user.emailVerified) return null;

  return (
    <div className={error ? 'message error' : 'message info-blue'}>
      <AccountIcon kind={error ? 'error' : 'mail'} />
      <span role={error ? 'alert' : undefined}>
        {error ?? 'Use the link in your inbox to verify this address.'}
      </span>
      <button
        type="button"
        className={
          sending ? 'detail-action waiting' : error ? 'detail-action' : 'detail-action secondary'
        }
        disabled={sending}
        onClick={() => void resendVerification()}
        aria-live="polite"
      >
        <AccountIcon kind={sending ? 'spin' : error ? 'refresh' : 'send'} />
        {sending ? 'Sending…' : error ? 'Try again' : 'Resend link'}
      </button>
    </div>
  );
}

export function AccountProfile(props: ProfileProps): ReactNode {
  const { user, onUserChange } = props;
  const [copyStatus, setCopyStatus] = useState<'copied' | 'error' | null>(null);
  const copied = copyStatus === 'copied';

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopyStatus(null), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copyEmail(): Promise<void> {
    if (copied) return;
    setCopyStatus(null);
    try {
      await navigator.clipboard.writeText(user.email);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('error');
    }
  }

  return (
    <section id="account-profile" className="hub-section" aria-label="Profile">
      <section className="line">
        <DisplayName user={user} onUserChange={onUserChange} />
      </section>
      <section className="line">
        <div className="detail">
          <span className="mark">
            <AccountIcon kind="mail" />
          </span>
          <dl>
            <dt className="key">
              Email
              <span className={user.emailVerified ? 'badge' : 'badge pending'}>
                <AccountIcon kind={user.emailVerified ? 'check' : 'clock'} />
                {user.emailVerified ? 'Verified' : 'Unverified'}
              </span>
            </dt>
            <dd className="value">{user.email}</dd>
          </dl>
          <button
            type="button"
            className={copied ? 'detail-action row-action done' : 'detail-action row-action'}
            onClick={() => void copyEmail()}
            aria-live="polite"
          >
            <AccountIcon kind={copied ? 'tick' : 'copy'} />
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        {copyStatus === 'error' && (
          <div className="message error" role="alert">
            <AccountIcon kind="error" />
            <span>Couldn’t copy automatically. Select the email address and copy it manually.</span>
          </div>
        )}
        <Verification {...props} />
      </section>
    </section>
  );
}
