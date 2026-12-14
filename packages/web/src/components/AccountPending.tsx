import type { ReactNode } from 'react';
import { ApiError } from '../lib/api';
import { ConnectionArt } from './LauncherArt';
import { APPS } from '../lib/apps';
import type { useAccountNavigation } from '../lib/useAccountNavigation';
import { AccountDetailsPending } from './AccountDetailsPending';
import { AccountIcon } from './AccountIcon';
import { AccountNavigation } from './AccountNavigation';
import { AccountShell } from './AccountShell';
import { Skeleton } from './Skeleton';

type Navigation = ReturnType<typeof useAccountNavigation>;

function PendingIdentity({ failed }: { failed: boolean }): ReactNode {
  return (
    <div className="hub-identity">
      {failed ? (
        <>
          <span className="account-avatar">
            <AccountIcon kind="profile" />
          </span>
          <div>
            <strong>Your account</strong>
            <p>Details unavailable</p>
          </div>
        </>
      ) : (
        <>
          <Skeleton className="account-avatar pending-id" />
          <div className="pending-person">
            <Skeleton className="pending-rule h-3 w-[79px]" />
            <Skeleton className="pending-rule h-[9px] w-[109px]" />
          </div>
        </>
      )}
    </div>
  );
}

function Placeholders({ section }: { section: Navigation['selected']['id'] }): ReactNode {
  if (section === 'profile' || section === 'data') {
    return <AccountDetailsPending section={section} />;
  }
  if (section === 'apps') {
    return (
      <div className="hub-app-grid pending-apps">
        {APPS.map((app) => (
          <div key={app.name} className="hub-app-link">
            <Skeleton className="placeholder-logo" />
            <div className="pending-copy" style={{ width: `${app.name.length}ch` }}>
              <Skeleton />
              <Skeleton />
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (section === 'devices') {
    return (
      <>
        <div className="pending-tools">
          <h2>Active devices</h2>
          <Skeleton className="pending-rule h-3 w-[60px]" />
        </div>
        {['current', 'other'].map((device) => (
          <div key={device} className="pending-device">
            <Skeleton className="pending-logo" />
            <div>
              <Skeleton
                className={
                  device === 'current'
                    ? 'pending-rule h-[13px] w-[54%]'
                    : 'pending-rule h-[13px] w-[42%]'
                }
              />
              <Skeleton
                className={
                  device === 'current' ? 'pending-rule h-2.5 w-[74%]' : 'pending-rule h-2.5 w-[67%]'
                }
              />
            </div>
            <Skeleton className="pending-rule h-2 w-[18px]" />
          </div>
        ))}
      </>
    );
  }
  return (
    <div className="space-y-3">
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-full" />
    </div>
  );
}

export function AccountPending({
  navigation,
  error,
  onRetry,
}: {
  navigation: Navigation;
  error: Error | null;
  onRetry: () => void;
}): ReactNode {
  const { selected } = navigation;
  const apps = selected.id === 'apps';
  const networkFailure = error instanceof ApiError && error.code === 'NETWORK';
  return (
    <AccountShell
      section={error && !apps ? undefined : selected.id}
      title={selected.title}
      subtitle={selected.subtitle}
      navigation={<AccountNavigation navigation={navigation} />}
      identity={<PendingIdentity failed={!!error} />}
    >
      {error ? (
        <div className="account-retry" role="alert">
          {apps ? (
            <>
              <ConnectionArt />
              <div className="retry-message">
                <h2>Your apps couldn’t load</h2>
                <p>{networkFailure ? 'Check your connection and try again.' : error.message}</p>
              </div>
            </>
          ) : (
            <>
              <svg
                width="86"
                height="74"
                viewBox="0 0 86 74"
                fill="none"
                strokeLinejoin="round"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <g stroke="#3d5c8e" strokeWidth="1.6">
                  <rect x="10" y="12" width="49" height="36" rx="6" fill="#e4edff" />
                  <path d="M29 49v9m10-9v9m-18 0h26m-37-18h48" />
                  <circle cx="34" cy="44" r="1" />
                  <rect x="48" y="24" width="26" height="41" rx="5" fill="#cfdefa" />
                  <path d="M57 29h7m-5 31h4" />
                </g>
                <circle cx="68" cy="51" r="13" fill="white" />
                <circle cx="68" cy="51" r="11" fill="#a55d2a" />
                <path d="M68 45v7m0 4v.1" stroke="white" strokeWidth="2.4" strokeLinecap="round" />
              </svg>
              <h2>We couldn’t load your {selected.id === 'devices' ? 'devices' : 'account'}</h2>
              <p>{error.message}</p>
            </>
          )}
          <button className="btn-primary" type="button" onClick={onRetry}>
            <AccountIcon kind="refresh" /> Try again
          </button>
        </div>
      ) : (
        <div role="status" aria-label="Loading your account">
          <div aria-hidden="true">
            <Placeholders section={selected.id} />
          </div>
        </div>
      )}
    </AccountShell>
  );
}
