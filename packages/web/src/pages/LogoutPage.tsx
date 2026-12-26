import { useEffect, useRef, useState, type ReactNode } from 'react';
import { authApi } from '../lib/api';
import { safeReturnTo } from '../lib/returnTo';
import { AuthCard, buttonClass } from '../components/AuthCard';
import { AccountIcon } from '../components/AccountIcon';
import { LogoutArt } from '../components/LogoutArt';
import { announceSessionChange } from '../lib/sessionChanges';

export function LogoutPage(): ReactNode {
  const [state, setState] = useState<'confirm' | 'pending' | 'failed'>('confirm');
  const pending = state === 'pending';
  const failed = state === 'failed';
  const request = useRef<Promise<{ ok: boolean }> | null>(null);

  useEffect(
    () => () => {
      request.current = null;
    },
    [],
  );

  async function signOut() {
    if (request.current) return;
    setState('pending');
    const operation = authApi.logout();
    request.current = operation;
    try {
      const result = await operation;
      if (!result.ok) throw new Error('Sign-out failed');
      announceSessionChange();
      if (request.current !== operation) return;
      const returnTo = new URLSearchParams(window.location.search).get('return_to');
      window.location.replace(safeReturnTo(returnTo) ?? '/login');
    } catch {
      if (request.current === operation) {
        request.current = null;
        setState('failed');
      }
    }
  }

  return (
    <AuthCard
      title={pending ? 'Signing out' : failed ? 'Sign-out failed' : 'Sign out of this browser?'}
      bodyClassName="exit-session"
    >
      <p
        id="exit-message"
        className="auth-subtitle"
        role={failed ? 'alert' : pending ? 'status' : undefined}
        aria-atomic="true"
      >
        {failed
          ? 'You may still be signed in to this browser.'
          : pending
            ? 'Ending your session in this browser.'
            : 'You’ll sign out of Accounts and connected apps in this browser. Other devices will stay signed in.'}
      </p>
      <LogoutArt failed={failed} />
      {pending ? (
        <div className="exit-wait" aria-hidden="true" />
      ) : (
        <>
          <button
            type="button"
            className={buttonClass}
            aria-describedby="exit-message"
            onClick={() => void signOut()}
          >
            <AccountIcon kind={failed ? 'refresh' : 'logout'} />
            {failed ? 'Try again' : 'Sign out'}
          </button>
          <a
            href="/account"
            className="col-span-full mt-2 py-3 text-center text-sm font-medium text-accent hover:underline"
          >
            Cancel
          </a>
        </>
      )}
    </AuthCard>
  );
}
