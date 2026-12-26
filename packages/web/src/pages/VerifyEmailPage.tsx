import { useLayoutEffect, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { returnAppFor, safeReturnTo } from '../lib/returnTo';
import { ApiError, authApi } from '../lib/api';
import { AuthCard } from '../components/AuthCard';
import { AccountIcon } from '../components/AccountIcon';
import { AppMark } from '../components/AppMark';
import { reassurance } from '../lib/reassurance';

export function VerifyEmailPage(): ReactNode {
  const [params] = useSearchParams();
  const [token] = useState(() => params.get('token'));
  useLayoutEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('token')) return;
    url.searchParams.delete('token');
    window.history.replaceState(window.history.state, '', url.href);
  }, []);
  const returnTo = safeReturnTo(params.get('return_to'));
  const returnApp = returnAppFor(returnTo);
  const resendHref = returnTo
    ? `/account?verify_return_to=${encodeURIComponent(returnTo)}`
    : '/account';
  // A link with no token is already an error, so say so on the first render rather than flashing
  // "Confirming your email..." at somebody whose link was truncated.
  const [status, setStatus] = useState<'ready' | 'pending' | 'ok' | 'error'>(
    token ? 'ready' : 'error',
  );

  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [retryable, setRetryable] = useState(false);
  const request = useRef<{ token: string; attempt: number; promise: Promise<unknown> } | null>(
    null,
  );
  useEffect(() => {
    if (!token || !attempt) return;
    let active = true;
    // Reuse the in-flight request across StrictMode subscriptions; verification spends its token.
    if (request.current?.token !== token || request.current.attempt !== attempt) {
      request.current = { token, attempt, promise: authApi.verifyEmail(token) };
    }
    void request.current.promise
      .then(() => {
        if (active) setStatus('ok');
      })
      .catch((err: unknown) => {
        if (!active) return;
        const retry =
          err instanceof ApiError && (err.status === 0 || err.status >= 500 || err.status === 429);
        setRetryable(retry);
        setError(retry && err instanceof Error ? err.message : null);
        setStatus('error');
      });
    return () => {
      active = false;
    };
  }, [token, attempt]);

  if (status === 'ok') {
    const destination = returnTo && returnApp;
    return (
      <AuthCard title="Email verified" outcome="verified">
        <p role="status" className="outcome-message">
          {destination
            ? 'You can close this page or return to the app.'
            : 'You can close this page or go to your account.'}
        </p>
        {returnTo && destination ? (
          <a href={returnTo} className="follow-up btn-primary">
            <AppMark name={destination.name} />
            <span>
              Continue to <span translate="no">{destination.name}</span>
            </span>
            <AccountIcon kind="forward" />
          </a>
        ) : (
          <Link to="/account" className="follow-up btn-primary">
            Go to your account <AccountIcon kind="forward" />
          </Link>
        )}
        <Link
          className="mt-4 block text-center text-sm font-medium text-accent"
          to="/account#account-security"
        >
          Set up a passkey
        </Link>
      </AuthCard>
    );
  }
  if (status === 'error' && !retryable) {
    return (
      <AuthCard title="Link expired or invalid" outcome="expired">
        <p role="alert" className="outcome-message">
          Open your account to request a new verification email.
        </p>
        <Link to={resendHref} className="follow-up btn-primary">
          Go to your account <AccountIcon kind="forward" />
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Verify your email" returnApp={returnApp} artwork="mail">
      {status === 'ready' && (
        <div className="space-y-4">
          <p className="text-sm text-muted">
            Confirm this email address for your aidenjang account. If you didn’t request this, close
            this page.
          </p>
          <button
            type="button"
            className="btn-primary w-full rounded-xl px-5 py-3 font-semibold"
            onClick={() => {
              setStatus('pending');
              setAttempt(1);
            }}
          >
            Confirm my email
          </button>
        </div>
      )}
      {status === 'pending' && (
        <div className="space-y-1">
          <p className="text-sm text-muted">Confirming your email...</p>
          <p role="status" className="text-xs text-muted">
            {reassurance('verify-email')}
          </p>
        </div>
      )}
      {status === 'error' && (
        <div className="flex flex-col items-start gap-4">
          <p role="alert" className="text-sm text-neg">
            {error ?? 'Could not verify your email. Please try again.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setStatus('pending');
              setAttempt((value) => value + 1);
            }}
            className="btn-primary rounded-xl px-5 py-3 font-semibold"
          >
            Try again
          </button>
          <Link to={resendHref} className="font-medium text-accent hover:underline">
            Go to your account to resend it
          </Link>
        </div>
      )}
    </AuthCard>
  );
}
