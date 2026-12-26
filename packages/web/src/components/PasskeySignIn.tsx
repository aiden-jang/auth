import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { passkeyUsedOnThisDevice, passkeysSupported, signInWithPasskey } from '../lib/passkeys';
import { safeReturnTo } from '../lib/returnTo';
import { reassurance } from '../lib/reassurance';
import { WebAuthnAbortService } from '@simplewebauthn/browser';
import { reportAnalytics } from '../../../../analytics/browser.js';
import { AccountIcon } from './AccountIcon';

/*
 * A new browser can still use a synced passkey or another device.
 *
 * Cancelling shows no error: cancel, no-match and timeout are reported identically.
 */
export function PasskeySignIn({
  returnTo,
  returning = false,
}: {
  returnTo?: string | null;
  returning?: boolean;
}): ReactNode {
  const [preferred] = useState(passkeyUsedOnThisDevice);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<AbortController | null>(null);
  useLayoutEffect(
    () => () => {
      if (pending.current) {
        pending.current.abort();
        WebAuthnAbortService.cancelCeremony();
      }
    },
    [],
  );

  if (!passkeysSupported()) return null;

  async function go(): Promise<void> {
    if (pending.current) return;
    const request = new AbortController();
    pending.current = request;
    setBusy(true);
    setError(null);
    reportAnalytics({ name: 'passkey_prompt_opened' });
    const outcome = await signInWithPasskey({ signal: request.signal });
    if (request.signal.aborted) return;
    if (outcome.kind === 'ok') {
      // replace, not assign: back should not return to the sign-in form once you are through it.
      window.location.replace(safeReturnTo(returnTo ?? null) ?? '/account');
      return;
    }
    pending.current = null;
    setBusy(false);
    if (outcome.kind === 'cancelled') reportAnalytics({ name: 'passkey_prompt_dismissed' });
    if (outcome.kind === 'error') setError(outcome.message);
  }

  return (
    <div className={returning ? 'passkey-choice' : 'mb-4'}>
      <button
        type="button"
        onClick={() => void go()}
        disabled={busy}
        className={`${preferred ? 'btn-primary' : 'border border-line bg-white text-ink'} flex w-full items-center justify-center gap-2 rounded-[9px] px-4 py-3 text-sm font-medium transition disabled:opacity-60`}
      >
        <AccountIcon kind="key" />
        {busy ? (
          'Waiting for your device...'
        ) : returning ? (
          <span>
            Use a passkey<small>Confirm on your device</small>
          </span>
        ) : (
          'Sign in with a passkey'
        )}
        {returning && <AccountIcon kind="arrow" />}
      </button>
      {(busy || (!returning && preferred)) && (
        <p role={busy ? 'status' : undefined} className="mt-2 text-center text-xs text-muted">
          {busy
            ? reassurance('passkey')
            : 'No password to type or remember. Your device confirms it is you.'}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-center text-xs text-neg">
          {error}
        </p>
      )}
    </div>
  );
}
