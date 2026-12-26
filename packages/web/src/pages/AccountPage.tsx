import { startTransition, useEffect, useState, type ReactNode } from 'react';
import { ApiError, authApi, googleEnabled, type AuthUser } from '../lib/api';
import { AccountShell } from '../components/AccountShell';
import { AccountNavigation } from '../components/AccountNavigation';
import { SecurityReview } from '../components/SecurityReview';
import { useAccountNavigation } from '../lib/useAccountNavigation';
import { AccountIcon } from '../components/AccountIcon';
import { AccountPending } from '../components/AccountPending';
import { AccountProfile } from '../components/AccountProfile';
import { AppLauncher } from '../components/AppLauncher';
import { DeleteAccount } from '../components/DeleteAccount';
import { exactTime } from '../lib/exactTime';
import { useSessions } from '../lib/useSessions';
import { ConnectedAccounts, type GoogleFeedback } from '../components/ConnectedAccounts';
import { ExportAccount } from '../components/ExportAccount';
import { PasskeyList } from '../components/PasskeyList';
import { PasswordSection } from '../components/PasswordSection';
import { SessionList } from '../components/SessionList';
import { useStepUp } from '../components/StepUpPrompt';
import { safeReturnTo } from '../lib/returnTo';
import { SESSION_CHANGE_CHANNEL } from '../lib/sessionChanges';

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = 60_000;
  const hr = 60 * min;
  const day = 24 * hr;
  if (diff < 2 * min) return 'active now';
  if (diff < hr) return `${Math.floor(diff / min)}m ago`;
  if (diff < day) return `${Math.floor(diff / hr)}h ago`;
  if (diff < 7 * day) return `${Math.floor(diff / day)}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/*
 * The message a failed "Connect Google" round-trip redirects back with. Read straight from the URL
 * rather than in an effect: it cannot change while the page is open.
 */
function readGoogleLinkError(): string | null {
  const params = new URLSearchParams(window.location.search);
  if (params.get('error') !== 'google_failed') return null;
  switch (params.get('reason')) {
    case 'google_already_linked':
      return 'This Google account is linked to another account. Choose Connect to try a different one.';
    case 'fresh_proof_required':
      return 'Google could not confirm a recent sign-in. Use a passkey, password or email recovery.';
    case 'session_changed':
    case 'link_unauthenticated':
      return 'Your session expired. Sign in again to connect Google.';
    default:
      return 'Could not connect Google. Please try again.';
  }
}

export function AccountPage(): ReactNode {
  const sessions = useSessions();
  const navigation = useAccountNavigation();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [changingPw, updateChangingPw] = useState(
    () => new URLSearchParams(window.location.search).get('password') === 'change',
  );
  const stepUp = useStepUp(user, changingPw ? '/account?password=change' : '/account');
  const verificationReturnTo = safeReturnTo(
    new URLSearchParams(window.location.search).get('verify_return_to'),
  );

  function updateUser(change: Partial<AuthUser>): void {
    setUser((current) => (current ? { ...current, ...change } : current));
  }

  function setChangingPw(open: boolean): void {
    navigation.select('signin', true);
    updateChangingPw(open);
    if (!open) {
      if (securityReviewStatus === 'secured') dismissSecurityReview();
      const url = new URL(window.location.href);
      url.searchParams.delete('password');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
  }
  const [pwDone, setPwDone] = useState(false);
  // Read once, on the first render: the ?error the Google callback redirects back with is fixed
  // by the time this page mounts, so deriving it in an effect only costs a second render.
  const [googleLinkError] = useState(readGoogleLinkError);
  /* Stamped once. "Added in the last day" only has to be right to the hour, and reading the clock
     while rendering makes the same list render differently twice. */
  const [mountedAt] = useState(() => Date.now());
  const [googleMsg, setGoogleMsg] = useState<GoogleFeedback>(
    googleLinkError ? { tone: 'error', text: googleLinkError } : null,
  );
  const [securityReview, setSecurityReview] = useState(
    () => new URLSearchParams(window.location.search).get('security') === 'review',
  );
  const [securityReviewStatus, setSecurityReviewStatus] = useState<
    'securing' | 'secured' | 'failed' | null
  >(null);

  function dismissSecurityReview(): void {
    setSecurityReview(false);
    setSecurityReviewStatus(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('security');
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  }

  async function secureAccount(): Promise<void> {
    if (!user || sessions.revokingOthers) return;
    setSecurityReviewStatus('securing');
    const secured = await sessions.revokeOthers({ reportError: false });
    if (!secured) {
      setSecurityReviewStatus('failed');
      return;
    }
    // Mount the autofocus field in the same transition that reveals its tab.
    startTransition(() => {
      setSecurityReviewStatus('secured');
      if (user.hasPassword) {
        setPwDone(false);
        setChangingPw(true);
      }
    });
  }

  useEffect(() => {
    let active = true;
    let accountId: string | undefined;
    const redirectIfSignedOut = (error: unknown): boolean => {
      if (!(error instanceof ApiError) || error.status !== 401) return false;
      window.location.replace(`/login?return_to=${encodeURIComponent(window.location.href)}`);
      return true;
    };
    const checkAuth = (): void => {
      authApi
        .me()
        .then((r) => {
          if (active) {
            accountId = r.user.id;
            setUser(r.user);
            setLoadError(null);
          }
        })
        .catch((error: unknown) => {
          if (!active) return;
          if (!redirectIfSignedOut(error)) {
            setLoadError(
              error instanceof Error ? error : new Error('Check your connection and try again.'),
            );
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    checkAuth();
    // A bfcache restore can bring back the account screen after logout; verify before showing it.
    const onPageShow = (event: PageTransitionEvent): void => {
      if (event.persisted) {
        setLoading(true);
        checkAuth();
      }
    };
    const checkSession = (): void => {
      // A background check must never replace profile or sign-in changes being saved here.
      void authApi
        .me()
        .then(({ user: current }) => {
          if (active && accountId && current.id !== accountId) window.location.reload();
        })
        .catch((error: unknown) => {
          if (active) redirectIfSignedOut(error);
        });
    };
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') checkSession();
    };
    const sessionChanges =
      typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(SESSION_CHANGE_CHANNEL);
    sessionChanges?.addEventListener('message', checkSession);
    window.addEventListener('pageshow', onPageShow);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      sessionChanges?.close();
      window.removeEventListener('pageshow', onPageShow);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [loadAttempt]);

  // Drop the ?error from the address bar once it has been read, so a reload does not re-announce it.
  useEffect(() => {
    if (googleLinkError) {
      const url = new URL(window.location.href);
      url.searchParams.delete('error');
      url.searchParams.delete('reason');
      url.hash = 'account-security';
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
  }, [googleLinkError]);

  function logout(): void {
    const login = `/login?return_to=${encodeURIComponent(window.location.href)}`;
    window.location.assign(
      `/logout?return_to=${encodeURIComponent(new URL(login, window.location.origin).href)}`,
    );
  }

  if (loading || loadError) {
    return (
      <AccountPending
        navigation={navigation}
        error={loading ? null : loadError}
        onRetry={() => {
          setLoading(true);
          setLoadAttempt((attempt) => attempt + 1);
        }}
      />
    );
  }
  if (!user) return null;

  const signIn = navigation.selected.id === 'signin';
  const editing = signIn && changingPw;
  const passwordTitle = user.hasPassword ? 'Change password' : 'Set a password';
  const passwordIntro =
    !user.hasPassword && user.hasGoogle
      ? 'Add email and password sign-in. You can keep using Google.'
      : '';
  const review = securityReview && (
    <SecurityReview
      status={securityReviewStatus}
      hasPassword={user.hasPassword}
      hasGoogle={user.hasGoogle}
      busy={sessions.revokingOthers}
      onDismiss={dismissSecurityReview}
      onSecure={secureAccount}
    />
  );

  return (
    <AccountShell
      section={navigation.selected.id}
      title={editing ? passwordTitle : navigation.selected.title}
      subtitle={
        editing ? passwordIntro : signIn && securityReview ? '' : navigation.selected.subtitle
      }
      navigation={<AccountNavigation navigation={navigation} />}
      identity={
        <div className="hub-identity">
          <span className="account-avatar" aria-hidden>
            {Array.from(user.displayName).slice(0, 2).join('')}
          </span>
          <div>
            <strong>{user.displayName}</strong>
            <p>{user.email}</p>
          </div>
        </div>
      }
      action={
        <button type="button" onClick={logout} className="hub-logout">
          <AccountIcon kind="logout" />
          Log out
        </button>
      }
    >
      {stepUp.prompt}
      <div hidden={navigation.selected.id !== 'apps'}>
        <AppLauncher />
      </div>

      <div hidden={navigation.selected.id !== 'profile'}>
        <AccountProfile
          user={user}
          onUserChange={updateUser}
          verificationReturnTo={verificationReturnTo}
        />
      </div>

      <section
        hidden={navigation.selected.id !== 'signin'}
        id="account-security"
        className="hub-section"
        aria-label="Sign-in & security"
      >
        {signIn && review}
        <PasswordSection
          user={user}
          changingPw={changingPw}
          secured={securityReviewStatus === 'secured'}
          setChangingPw={setChangingPw}
          pwDone={pwDone}
          setPwDone={setPwDone}
          guard={stepUp.guard}
          onPasswordAdded={() => updateUser({ hasPassword: true })}
          onFinished={() => {
            sessions.passwordChanged();
            if (securityReview && securityReviewStatus !== 'secured') dismissSecurityReview();
          }}
        />

        {googleEnabled && !changingPw && (
          <ConnectedAccounts
            user={user}
            googleMsg={googleMsg}
            setGoogleMsg={setGoogleMsg}
            guard={stepUp.guard}
            onDisconnected={() => updateUser({ hasGoogle: false })}
          />
        )}
        {!changingPw && <PasskeyList guard={stepUp.guard} />}
        {!changingPw && (
          <p className="text-sm text-muted mt-4">
            {user.emailVerified
              ? 'Your email is verified for account recovery.'
              : 'Verify your email in Profile so you can recover your account.'}
          </p>
        )}
      </section>

      <div hidden={navigation.selected.id !== 'devices'}>
        {navigation.selected.id === 'devices' &&
          !(securityReviewStatus === 'secured' && user.hasPassword) &&
          review}
        <SessionList
          sessions={sessions}
          mountedAt={mountedAt}
          timeAgo={timeAgo}
          exactTime={exactTime}
        />
      </div>
      <div hidden={navigation.selected.id !== 'data'}>
        <ExportAccount />
        <DeleteAccount user={user} guard={stepUp.guard} />
      </div>
    </AccountShell>
  );
}
