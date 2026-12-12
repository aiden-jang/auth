import { useRef, type ReactNode } from 'react';
import type { SessionInfo } from '../lib/api';
import { reassurance } from '../lib/reassurance';
import { sessionHorizon, type SessionHorizon } from '../lib/sessionHorizon';
import { useReturnFocus } from '../lib/useReturnFocus';
import type { Sessions } from '../lib/useSessions';
import { AccountIcon } from './AccountIcon';
import { inputClass } from './AuthCard';
import { Skeleton } from './Skeleton';

interface SessionListProps {
  sessions: Sessions;
  /** Stamped once by the page, so "added in the last day" does not change mid-render. */
  mountedAt: number;
  timeAgo: (iso: string) => string;
  exactTime: (iso: string) => string;
}

export function SessionList({
  sessions,
  mountedAt,
  timeAgo,
  exactTime,
}: SessionListProps): ReactNode {
  const { list, error, refreshing, justRefreshed, revokingOthers, savingName } = sessions;
  return (
    <section id="active-sessions" aria-label="Active sessions" className="hub-section">
      <div className="hub-section-top">
        <h2>Active devices</h2>
        <button
          type="button"
          onClick={() => void sessions.refresh(true)}
          disabled={refreshing}
          className="hub-device-refresh"
        >
          <AccountIcon kind="refresh" />
          {refreshing ? 'Refreshing…' : justRefreshed ? 'Up to date' : 'Refresh'}
        </button>
      </div>
      {((list === null && !error) || refreshing) && (
        <p role="status" className="mt-3 text-xs text-muted">
          {reassurance('sessions')}
        </p>
      )}
      <ul className="hub-device-list">
        {list === null && !error ? (
          <>
            <li>
              <Skeleton className="h-14 w-full" />
            </li>
            <li>
              <Skeleton className="h-14 w-full" />
            </li>
          </>
        ) : list?.length === 0 ? (
          <li className="text-sm text-muted">No active sessions.</li>
        ) : (
          list?.map((session) => {
            const expanded = sessions.expandedId === session.id;
            const horizon = sessionHorizon(session.createdAt, session.expiresAt);
            const recentlyAdded =
              !session.current &&
              mountedAt - new Date(session.createdAt).getTime() < 24 * 60 * 60 * 1000;
            return (
              <li key={session.id} className="hub-device">
                <button
                  type="button"
                  disabled={savingName}
                  onClick={() => sessions.setExpandedId(expanded ? null : session.id)}
                  aria-expanded={expanded}
                  className="hub-device-trigger"
                >
                  <span className="hub-device-icon">
                    <AccountIcon
                      kind={
                        /iphone|ipad|ios|android/i.test(session.device ?? '') ? 'phone' : 'monitor'
                      }
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="hub-device-name">
                      <span className="break-words text-sm font-medium text-ink">
                        {session.device ?? 'Unknown device'}
                      </span>
                      {session.current && <span className="hub-device-current">This device</span>}
                      {recentlyAdded && <span className="shrink-0 text-xs text-accent">new</span>}
                      {horizon.tone === 'soon' && (
                        <span className="shrink-0 text-xs text-neg">expires soon</span>
                      )}
                    </span>
                    <span className="mt-1 block text-xs text-muted">
                      {[session.location, timeAgo(session.lastSeenAt)].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <AccountIcon kind="chevron" />
                </button>
                {expanded && (
                  <DeviceDetails
                    sessions={sessions}
                    session={session}
                    horizon={horizon}
                    exactTime={exactTime}
                  />
                )}
              </li>
            );
          })
        )}
      </ul>
      {list && list.length > 1 && (
        <button
          type="button"
          onClick={() => void sessions.revokeOthers()}
          disabled={revokingOthers || savingName}
          className="hub-device-revoke-others"
        >
          {revokingOthers ? 'Signing out…' : 'Sign out everywhere else'}
        </button>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-neg">
          {error}
        </p>
      )}
    </section>
  );
}

function DeviceDetails({
  sessions,
  session,
  horizon,
  exactTime,
}: {
  sessions: Sessions;
  session: SessionInfo;
  horizon: SessionHorizon;
  exactTime: (iso: string) => string;
}): ReactNode {
  const { savingName, nameDraft } = sessions;
  const editing = sessions.renamingId === session.id;
  const revoking = sessions.revokingId === session.id;
  const renameButton = useRef<HTMLButtonElement>(null);
  useReturnFocus(editing, () => renameButton.current);
  return (
    <div className="hub-device-details">
      {editing && (
        <form
          onSubmit={(event) => void sessions.rename(event, session.id)}
          className="hub-device-editor"
        >
          <label className="min-w-0 font-medium">
            Device name
            <input
              autoFocus
              maxLength={40}
              value={nameDraft}
              onChange={(event) => sessions.setNameDraft(event.target.value)}
              placeholder="Device name"
              className={`${inputClass} mt-2 py-2 font-normal`}
            />
          </label>
          <div className="flex gap-2">
            <button type="button" disabled={savingName} onClick={sessions.cancelRename}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingName || !nameDraft.trim()}
              className="btn-primary"
            >
              {savingName ? 'Saving…' : 'Save name'}
            </button>
          </div>
        </form>
      )}
      <dl>
        <div>
          <dt>Last active</dt>
          <dd>
            <time dateTime={session.lastSeenAt}>{exactTime(session.lastSeenAt)}</time>
          </dd>
        </div>
        <div>
          <dt>First sign-in</dt>
          <dd>
            <time dateTime={session.createdAt}>{exactTime(session.createdAt)}</time>
          </dd>
        </div>
        <div>
          <dt>Location (approx.)</dt>
          <dd>{session.location ?? 'Not available'}</dd>
        </div>
      </dl>
      <div className="hub-device-lifetime">
        <div className="flex items-center justify-between gap-3">
          <span className={`font-medium ${horizon.tone === 'soon' ? 'text-neg' : 'text-ink'}`}>
            {horizon.label}
          </span>
          <span className="tnum text-muted">{horizon.percentRemaining}% left</span>
        </div>
        <div
          className="mt-[9px] h-[5px] overflow-hidden rounded-full bg-paper-selected"
          role="progressbar"
          aria-label={`${session.device ?? 'This session'} lifetime remaining`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={horizon.percentRemaining}
        >
          <div
            className={`h-full rounded-full motion-safe:transition-[width] ${horizon.tone === 'soon' ? 'bg-neg' : 'bg-accent'}`}
            style={{ width: `${horizon.percentRemaining}%` }}
          />
        </div>
      </div>
      {(!editing || !session.current) && (
        <div className="hub-device-actions">
          {!editing && (
            <button
              ref={renameButton}
              type="button"
              data-rename-session={session.id}
              onClick={() => sessions.beginRename(session)}
            >
              <AccountIcon kind="edit" />
              Rename device
            </button>
          )}
          {!session.current && (
            <button
              type="button"
              onClick={() => void sessions.revoke(session.id)}
              disabled={revoking || savingName}
              className="hub-device-revoke"
            >
              <AccountIcon kind="logout" />
              {revoking ? 'Signing out…' : 'Sign out'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
