import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  authApi,
  googleEnabled,
  isReauthRequired,
  reauthCanUsePassword,
  type AuthUser,
} from '../lib/api';
import { confirmPasskey, passkeysSupported } from '../lib/passkeys';
import { WebAuthnAbortService } from '@simplewebauthn/browser';
import { reassurance } from '../lib/reassurance';
import { AccountIcon } from './AccountIcon';
import { GoogleMark } from './GoogleMark';
import { PasswordInput } from './PasswordInput';
import { IdentityArt } from './IdentityArt';
import '../identity.css';

const actions = {
  'add a passkey': {
    name: 'add a passkey',
    button: 'Add passkey',
    retry: 'select Add passkey again',
    description: 'Confirm your identity before adding a new way to sign in.',
  },
  'connect Google': {
    name: 'connect Google',
    button: 'Connect Google',
    retry: 'select Connect again',
    description: 'Confirm your identity before choosing a Google account.',
  },
  'unlink Google': {
    name: 'disconnect Google',
    button: 'Disconnect Google',
    retry: 'select Disconnect again',
    description: 'After you disconnect, you can still sign in with your email and password.',
  },
  'remove a passkey': {
    name: 'remove this passkey',
    button: 'Remove passkey',
    retry: 'select Remove again',
    description: 'You won’t be able to use this passkey to sign in to your account.',
  },
  'add a password': {
    name: 'set a password',
    button: 'Set password',
    retry: 'set your password',
    description: 'Confirm your identity to add email and password sign-in.',
  },
  'delete your account': {
    name: 'delete your account',
    button: 'Delete my account',
    retry: 'confirm deletion',
    description: 'This will permanently delete your account and sign you out of every app.',
  },
};

type Action = keyof typeof actions;

interface Pending {
  resolve: (confirmed: boolean) => void;
  trigger: HTMLElement | null;
  canUsePassword: boolean;
  canUsePasskey: boolean;
  returnTo: string | undefined;
  label: Action;
}

export interface StepUp {
  /**
   * Run an action, and if the server wants re-confirmation, ask for it and run the action again.
   * Any other failure is rethrown so the caller's own error handling still owns it.
   */
  guard: (
    label: Action,
    run: () => Promise<void>,
    trigger?: HTMLElement | null,
    returnTo?: string,
  ) => Promise<boolean>;
  prompt: ReactNode;
}

// Ask for confirmation only when the server refuses the action. It owns the freshness window.
export function useStepUp(user: AuthUser | null, returnTo: string): StepUp {
  const [pending, setPending] = useState<Pending | null>(null);

  const pendingRef = useRef<Pending | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      pendingRef.current?.resolve(false);
      pendingRef.current = null;
    };
  }, []);

  const settle = useCallback((confirmed: boolean) => {
    const current = pendingRef.current;
    pendingRef.current = null;
    current?.resolve(confirmed);
    setPending(null);
  }, []);

  const guard = useCallback(
    async (
      label: Action,
      run: () => Promise<void>,
      opener?: HTMLElement | null,
      actionReturnTo?: string,
    ): Promise<boolean> => {
      if (pendingRef.current) return false;
      const trigger =
        opener ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
      try {
        await run();
        return true;
      } catch (err) {
        if (!isReauthRequired(err)) throw err;
        // Another action can reach this point while the first request is in flight.
        // Keep the first prompt and let the other caller clear its pending state.
        if (!mounted.current || pendingRef.current) return false;
        const confirmed = await new Promise<boolean>((resolve) => {
          const next = {
            resolve,
            trigger,
            canUsePassword: reauthCanUsePassword(err),
            canUsePasskey: err.details.canUsePasskey === true && passkeysSupported(),
            returnTo: actionReturnTo,
            label,
          };
          pendingRef.current = next;
          setPending(next);
        });
        if (!confirmed || !mounted.current) return false;
        if (err.details.accountId && (await authApi.me()).user.id !== err.details.accountId)
          throw new Error('Account changed. Reload before trying again.');
        if (!mounted.current) return false;
        // Resume the original caller so its error handler owns a failed action after reauthentication.
        await run();
        return true;
      }
    },
    [],
  );

  const cancel = useCallback(() => settle(false), [settle]);
  const confirm = useCallback(() => settle(true), [settle]);
  const prompt = pending ? (
    <StepUpDialog
      pending={pending}
      email={user?.email}
      googleHref={googleEnabled && user?.hasGoogle ? (pending.returnTo ?? returnTo) : null}
      recoveryHref={
        pending.returnTo
          ? `/forgot-password?return_to=${encodeURIComponent(pending.returnTo)}`
          : '/forgot-password'
      }
      onClose={cancel}
      onConfirmed={confirm}
    />
  ) : null;

  return { guard, prompt };
}

function StepUpDialog({
  pending,
  email,
  googleHref,
  recoveryHref,
  onClose,
  onConfirmed,
}: {
  pending: Pending;
  email: string | undefined;
  googleHref: string | null;
  recoveryHref: string;
  onClose: () => void;
  onConfirmed: () => void;
}): ReactNode {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const controller = useRef<AbortController | null>(null);
  const [proved, setProved] = useState(false);
  function verified() {
    if (!panel.current?.isConnected) return;
    if (pending.label === 'delete your account') {
      setProved(true);
      setBusy(false);
      setPassword('');
    } else onConfirmed();
  }
  async function alternative(method: 'passkey' | 'google') {
    if (busy) return;
    setBusy(true);
    setError(null);
    const abort = new AbortController();
    controller.current = abort;
    try {
      if (method === 'google' && googleHref) {
        const { url } = await authApi.reauthGoogle(googleHref);
        if (!abort.signal.aborted) window.location.assign(url);
        return;
      }
      const result = await confirmPasskey(abort.signal);
      if (abort.signal.aborted) return;
      if (result.kind === 'ok') verified();
      if (result.kind === 'error') setError(result.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not confirm your identity.');
    } finally {
      if (!abort.signal.aborted) setBusy(false);
    }
  }

  useEffect(() => {
    const previous = pending.trigger;
    const root = document.getElementById('root');
    const wasInert = root?.inert ?? false;
    if (root) root.inert = true;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
      if (event.key !== 'Tab') return;
      const controls = Array.from(
        panel.current?.querySelectorAll<HTMLElement>('input, button, a[href]') ?? [],
      ).filter((control) => !control.hasAttribute('disabled'));
      const first = controls[0],
        last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      }
      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    panel.current?.querySelector<HTMLElement>('input, button, a[href]')?.focus();
    return () => {
      controller.current?.abort();
      WebAuthnAbortService.cancelCeremony();
      document.removeEventListener('keydown', onKey);
      if (root) root.inert = wasInert;
      // The caller's pending button becomes enabled after its guard resumes.
      window.requestAnimationFrame(() => previous?.isConnected && previous.focus());
    };
  }, [onClose, pending.trigger]);

  async function confirm(): Promise<void> {
    if (busy || !password) return;
    setBusy(true);
    setError(null);
    try {
      await authApi.reauth(password);
      verified();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work.');
      setBusy(false);
    }
  }

  const action = actions[pending.label];
  const cancel = (
    <button type="button" onClick={onClose} className="identity-action identity-dismiss">
      Not now
    </button>
  );
  const explanation =
    pending.canUsePassword || pending.canUsePasskey || proved
      ? action.description
      : googleHref
        ? `Sign in with your linked Google account, then return here and ${action.retry}.`
        : pending.label === 'add a password'
          ? 'Request a password reset link by email and use it to set your password.'
          : `Request a password reset link by email. Set a password, then sign in again to ${action.name}.`;

  // Keep the dialog outside the inert app root and any transformed containing block.
  return createPortal(
    <div
      className="fixed inset-0 z-50 grid grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] place-items-center bg-canvas/80 p-4 backdrop-blur-sm"
      // A click on the backdrop closes, but only when it started there, or dragging to select text
      // inside the dialog and releasing outside counts as "clicked away".
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="stepup-title"
        aria-describedby="stepup-why"
        className="step-up-panel"
      >
        <IdentityArt />
        <h2 id="stepup-title">
          {pending.canUsePassword ? `${action.button}?` : `Before you ${action.name}`}
        </h2>
        <p id="stepup-why">{explanation}</p>
        {error && (
          <p id="stepup-error" role="alert" className="mt-2 text-sm text-neg">
            {error}
          </p>
        )}
        {pending.canUsePasskey && !proved && (
          <button
            type="button"
            className="identity-action identity-alternate mt-3 w-full"
            disabled={busy}
            onClick={() => void alternative('passkey')}
          >
            <AccountIcon kind="passkey" />
            Confirm with a passkey
          </button>
        )}
        {proved ? (
          <div className="identity-actions">
            {cancel}
            <button
              type="button"
              className="identity-action identity-primary"
              onClick={onConfirmed}
            >
              {action.button}
            </button>
          </div>
        ) : pending.canUsePassword ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void confirm();
            }}
          >
            <label htmlFor="stepup-password">Your password</label>
            <PasswordInput
              id="stepup-password"
              value={password}
              onChange={(value) => {
                setPassword(value);
                setError(null);
              }}
              autoComplete="current-password"
              placeholder="Enter your password"
              describedBy={error ? 'stepup-error' : undefined}
              required
            />
            <div className="identity-actions identity-pair">
              {cancel}
              <button
                type="submit"
                disabled={busy || !password}
                className="identity-action identity-primary"
              >
                {busy ? 'Checking…' : action.button}
              </button>
            </div>
            {busy && (
              <p role="status" className="mt-2 text-center text-xs text-muted">
                {reassurance('reauth')}
              </p>
            )}
          </form>
        ) : (
          <div className="identity-actions">
            {googleHref && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void alternative('google')}
                className="identity-action identity-primary identity-google"
              >
                <GoogleMark />
                Sign in with Google
              </button>
            )}
            <Link
              to={recoveryHref}
              state={email ? { email } : undefined}
              className={`identity-action ${googleHref ? 'identity-alternate' : 'identity-primary'}`}
            >
              <AccountIcon kind="mail" />
              Reset by email
            </Link>
            {cancel}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
