import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { sessionClient } from '../../../shared/sessionClients';
import { AuthCard, buttonClass } from '../components/AuthCard';
import { maskEmail } from '../lib/recentAccount';
import { returnAppFor, type ReturnApp } from '../lib/returnTo';

const opaque = /^[A-Za-z0-9_-]{43}$/;
type Action = 'continue' | 'cancel';
type Consent = { app: ReturnApp; origin: string; user: { id: string; email: string } | null };
type Screen = Consent | 'loading' | 'expired' | 'unavailable';

function readConsent(value: unknown): Consent | null {
  if (
    !value ||
    typeof value !== 'object' ||
    !('clientId' in value) ||
    typeof value.clientId !== 'string' ||
    !('origin' in value) ||
    !('user' in value)
  )
    return null;
  const origin = sessionClient(value.clientId);
  if (!origin || value.origin !== origin) return null;
  const app = returnAppFor(origin);
  if (!app || app.name !== value.clientId) return null;
  const { user } = value;
  if (user === null) return { app, origin, user };
  if (
    !user ||
    typeof user !== 'object' ||
    !('id' in user) ||
    typeof user.id !== 'string' ||
    !user.id ||
    !('email' in user) ||
    typeof user.email !== 'string' ||
    !/^[^\s@]+@[^\s@]+$/.test(user.email)
  )
    return null;
  return { app, origin, user: { id: user.id, email: user.email } };
}

function callback(value: unknown, origin: string, action: Action): string | null {
  if (!value || typeof value !== 'object' || !('redirectTo' in value)) return null;
  const target = value.redirectTo;
  if (
    typeof target !== 'string' ||
    !target.startsWith(origin + '/auth/callback?') ||
    target.includes('#')
  )
    return null;
  const query = new URL(target).searchParams;
  if ([...query].length !== 2 || !opaque.test(query.get('state') ?? '')) return null;
  const valid =
    action === 'continue'
      ? opaque.test(query.get('code') ?? '')
      : query.get('error') === 'access_denied';
  return valid ? origin + '/auth/callback?' + query.toString() : null;
}

function authorize(
  signal: AbortSignal,
  request: string,
  decision?: {
    action: Action;
    accountId: string | null;
  },
) {
  const endpoint = decision ? '/auth/authorize' : '/auth/authorize?request=' + request;
  const timeout = AbortSignal.timeout(15_000);
  return fetch(endpoint, {
    cache: 'no-store',
    credentials: 'same-origin',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal: typeof AbortSignal.any === 'function' ? AbortSignal.any([signal, timeout]) : timeout,
    ...(decision
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ request, ...decision }),
        }
      : {}),
  });
}

function Expired() {
  return (
    <AuthCard title="Sign-in request expired" outcome="expired">
      <p className="outcome-message" role="alert">
        This request is invalid or has expired. Return to the app and start sign-in again.
      </p>
    </AuthCard>
  );
}

export function AuthorizePage(): ReactNode {
  const [params] = useSearchParams();
  const request = params.get('request');
  if (!request || !opaque.test(request) || [...params].length !== 1) return <Expired />;
  return <Decision key={request} request={request} />;
}

function Decision({ request }: { request: string }) {
  const [screen, setScreen] = useState<Screen>('loading');
  const [busy, setBusy] = useState<Action | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [changed, setChanged] = useState(false);
  const submitting = useRef<AbortController | null>(null);

  function refresh() {
    setBusy(null);
    submitting.current = null;
    setScreen('loading');
    setAttempt((n) => n + 1);
  }

  useLayoutEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const res = await authorize(signal, request);
        const next = res.status === 400 ? 'expired' : res.ok ? readConsent(await res.json()) : null;
        if (!signal.aborted) setScreen(next ?? 'unavailable');
      } catch {
        if (!signal.aborted) setScreen('unavailable');
      }
    }
    void load();
    const cancel = () => {
      controller.abort();
      submitting.current?.abort();
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) refresh();
    };
    window.addEventListener('pagehide', cancel);
    window.addEventListener('pageshow', restore);
    return () => {
      cancel();
      window.removeEventListener('pagehide', cancel);
      window.removeEventListener('pageshow', restore);
    };
  }, [request, attempt]);

  async function decide(action: Action) {
    if (submitting.current || typeof screen === 'string') return;
    const controller = new AbortController();
    submitting.current = controller;
    const { signal } = controller;
    setBusy(action);
    try {
      const res = await authorize(signal, request, { action, accountId: screen.user?.id ?? null });
      if (signal.aborted) return;
      if (res.status === 401 || res.status === 409) {
        setChanged(true);
        refresh();
        return;
      }
      if (res.status === 400) {
        setScreen('expired');
        return;
      }
      const target = res.ok && callback(await res.json(), screen.origin, action);
      if (signal.aborted) return;
      if (target) window.location.replace(target);
      else setScreen('unavailable');
    } catch {
      if (!signal.aborted) setScreen('unavailable');
    }
  }

  if (screen === 'loading') {
    return (
      <AuthCard title="Checking sign-in">
        <p role="status">Checking your account…</p>
      </AuthCard>
    );
  }
  if (screen === 'expired') return <Expired />;
  if (screen === 'unavailable') {
    return (
      <AuthCard title="Couldn’t confirm sign-in">
        <p role="alert" className="mb-5 text-sm text-muted">
          We couldn’t complete this request. Please try again.
        </p>
        <button type="button" className={buttonClass} onClick={refresh}>
          Try again
        </button>
      </AuthCard>
    );
  }

  const { app, user } = screen;
  const login = '/login?return_to=' + encodeURIComponent('/authorize?request=' + request);
  return (
    <AuthCard
      title={'Sign in to ' + app.name}
      returnApp={app}
      subtitle={
        user
          ? 'You’ll share your account ID, display name, email and email verification status with ' +
            app.name +
            '.'
          : 'Sign in to your aidenjang account, then confirm which account to use.'
      }
    >
      {changed && (
        <p role="alert" className="mb-4 text-sm text-muted">
          Your session changed. Check your account before continuing.
        </p>
      )}
      {user ? (
        <button
          type="button"
          className={buttonClass + ' [overflow-wrap:anywhere]'}
          disabled={!!busy}
          onClick={() => void decide('continue')}
        >
          {busy === 'continue' ? 'Continuing…' : 'Continue as ' + maskEmail(user.email)}
        </button>
      ) : (
        <Link
          className={buttonClass + ' flex items-center justify-center'}
          to={login}
          replace
          rel="noreferrer"
          aria-disabled={!!busy}
          onClick={(event) => {
            if (submitting.current) event.preventDefault();
          }}
        >
          Sign in to continue
        </Link>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
        {user && !busy && (
          <Link className="py-3 text-accent hover:underline" to={login} replace rel="noreferrer">
            Use a different account
          </Link>
        )}
        <button
          type="button"
          className={
            (user ? 'ml-auto' : 'mx-auto') + ' cursor-pointer py-3 text-muted hover:text-ink'
          }
          disabled={!!busy}
          onClick={() => void decide('cancel')}
        >
          {busy === 'cancel' ? 'Cancelling…' : 'Cancel'}
        </button>
      </div>
    </AuthCard>
  );
}
