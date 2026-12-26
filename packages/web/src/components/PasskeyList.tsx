import type { StepUp } from './StepUpPrompt';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { authApi, type Passkey } from '../lib/api';
import { addPasskey, passkeysSupported } from '../lib/passkeys';
import { Skeleton } from './Skeleton';
import { exactTime } from '../lib/exactTime';
import { SignInMethod, MethodNotice } from './SignInMethod';
import { AccountIcon } from './AccountIcon';

/* Removal goes through the account page's step-up prompt, so this only has to not swallow a refusal. */

export function PasskeyList({
  guard,
}: {
  /** Runs an action through the account page's step-up prompt, so a removal can ask for a password. */
  guard: StepUp['guard'];
}): ReactNode {
  const [passkeys, setPasskeys] = useState<Passkey[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const mounted = useRef(false);
  const latestLoad = useRef(0);

  const load = useCallback(async () => {
    const id = ++latestLoad.current;
    setLoading(true);
    setLoadError(false);
    try {
      const result = await authApi.listPasskeys();
      if (mounted.current && id === latestLoad.current) setPasskeys(result.passkeys);
    } catch {
      if (mounted.current && id === latestLoad.current) setLoadError(true);
    } finally {
      if (mounted.current && id === latestLoad.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    // Fetch on mount; loading and errors also belong to an explicit retry.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (passkeysSupported()) void load();
    return () => {
      mounted.current = false;
    };
  }, [load]);

  if (!passkeysSupported()) return null;

  async function add(): Promise<void> {
    if (busy) return;
    setBusy('add');
    setMessage(null);
    try {
      await guard(
        'add a passkey',
        async () => {
          const outcome = await addPasskey();
          if (!mounted.current) return;
          if (outcome.kind === 'cancelled') return; // backing out is not a failure
          if (outcome.kind === 'error') {
            setMessage({ tone: 'error', text: outcome.message });
            return;
          }
          setMessage({
            tone: 'success',
            text: `${outcome.value.label} added. You can now use it to sign in.`,
          });
          await load();
        },
        undefined,
        '/account#account-security',
      );
    } catch (err) {
      setMessage({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not add a passkey.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function remove(passkey: Passkey, trigger: HTMLButtonElement): Promise<void> {
    if (busy) return;
    setBusy(passkey.id);
    setMessage(null);
    try {
      await guard(
        'remove a passkey',
        async () => {
          await authApi.deletePasskey(passkey.id);
          if (!mounted.current) return;
          setPasskeys((keys) => keys?.filter((key) => key.id !== passkey.id) ?? null);
          await load();
        },
        trigger,
        '/account#account-security',
      );
    } catch (err) {
      setMessage({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not remove that passkey.',
      });
    } finally {
      setBusy(null);
    }
  }

  const waiting = busy === 'add';
  const status =
    !passkeys || loadError ? null : passkeys.length ? `${passkeys.length} saved` : 'None added';
  return (
    <SignInMethod
      name="Passkeys"
      mark={<AccountIcon kind="passkey" />}
      status={status}
      action={
        <button
          type="button"
          onClick={() => void add()}
          disabled={busy !== null}
          className={waiting ? 'method-action method-busy' : 'method-action method-primary'}
        >
          <AccountIcon kind={waiting ? 'hourglass' : 'plus'} />
          {waiting ? 'Waiting…' : 'Add passkey'}
        </button>
      }
    >
      {waiting && (
        <MethodNotice tone="info">
          Follow the prompt on your device to finish adding your passkey.
        </MethodNotice>
      )}
      {message && <MethodNotice tone={message.tone}>{message.text}</MethodNotice>}
      {loadError && (
        <div className="passkey-retry">
          <MethodNotice tone="error">Couldn’t load your passkeys.</MethodNotice>
          <button
            type="button"
            className="method-action"
            disabled={busy !== null}
            onClick={() => void load()}
          >
            <AccountIcon kind="refresh" /> Try again
          </button>
        </div>
      )}
      {passkeys === null && loading && (
        <div className="mt-4 space-y-2" role="status" aria-label="Loading passkeys">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      )}
      {passkeys?.length === 0 && !loading && !loadError && !waiting && (
        <p className="passkey-explain">Sign in with your face, fingerprint or device PIN.</p>
      )}
      {passkeys && passkeys.length > 0 && (
        <ul className="passkey-list">
          {passkeys.map((key) => (
            <li key={key.id}>
              <div className="passkey-name">
                <AccountIcon kind="credential" />
                <h3 id={`passkey-${key.id}`}>{key.label}</h3>
              </div>
              <div className="passkey-meta">
                <p>
                  {key.lastUsedAt ? (
                    <>
                      Last used <time dateTime={key.lastUsedAt}>{exactTime(key.lastUsedAt)}</time>
                    </>
                  ) : (
                    'Not used yet'
                  )}
                </p>
                {key.backedUp ? (
                  <span className="passkey-backed">
                    <AccountIcon kind="sync" /> Backed up
                  </span>
                ) : (
                  <span>Not backed up</span>
                )}
              </div>
              <button
                type="button"
                onClick={(event) => void remove(key, event.currentTarget)}
                disabled={busy !== null}
                aria-describedby={`passkey-${key.id}`}
                className="method-action passkey-remove"
              >
                {busy === key.id ? 'Removing…' : 'Remove'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </SignInMethod>
  );
}
