import { useEffect, useRef, useState, type ReactNode } from 'react';
import { authApi } from '../lib/api';
import { safeReturnTo } from '../lib/returnTo';
import { AuthCard, buttonClass } from '../components/AuthCard';
import { AccountIcon } from '../components/AccountIcon';
import { LogoutArt } from '../components/LogoutArt';
import { announceSessionChange } from '../lib/sessionChanges';

export function LogoutPage(): ReactNode {
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const request = useRef<{ attempt: number; promise: Promise<unknown> } | null>(null);

  useEffect(() => {
    let active = true;
    // StrictMode subscribes twice, but the session mutation must run only once per attempt.
    if (request.current?.attempt !== attempt)
      request.current = { attempt, promise: authApi.logout().then(announceSessionChange) };
    void request.current.promise
      .then(() => {
        if (!active) return;
        const returnTo = new URLSearchParams(window.location.search).get('return_to');
        window.location.replace(safeReturnTo(returnTo) ?? '/login');
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  return (
    <AuthCard title={failed ? 'Sign-out failed' : 'Signing out'} bodyClassName="exit-session">
      <p
        id="exit-message"
        className="auth-subtitle"
        role={failed ? 'alert' : 'status'}
        aria-atomic="true"
      >
        {failed
          ? 'You may still be signed in to this browser.'
          : 'Ending your session in this browser.'}
      </p>
      <LogoutArt failed={failed} />
      {failed ? (
        <button
          type="button"
          className={buttonClass}
          aria-describedby="exit-message"
          onClick={() => {
            setFailed(false);
            setAttempt((value) => value + 1);
          }}
        >
          <AccountIcon kind="refresh" />
          Try again
        </button>
      ) : (
        <div className="exit-wait" aria-hidden="true" />
      )}
    </AuthCard>
  );
}
