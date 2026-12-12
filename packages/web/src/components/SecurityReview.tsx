import type { ReactNode } from 'react';
import { AccountIcon } from './AccountIcon';

function ReviewShield({ secured, failed }: { secured: boolean; failed: boolean }): ReactNode {
  return (
    <svg
      className="review-shield"
      viewBox="0 0 68 72"
      fill="none"
      aria-hidden="true"
      stroke="currentColor"
      strokeLinejoin="round"
      strokeLinecap="round"
      strokeWidth="2.2"
    >
      <path
        d="M34 5c7.7 5.3 15.7 8.2 25 10.3V31c0 15-9.3 26.9-25 35C18.3 57.9 9 46 9 31V15.3C18.3 13.2 26.3 10.3 34 5Z"
        fill="#e0ebff"
      />
      <path
        d="M34 12c6.5 4 12.1 6 19 8v11c0 12.4-7.5 22.2-19 28.3C22.5 53.2 15 43.4 15 31V20c6.9-2 12.5-4 19-8Z"
        stroke="#9ab8f2"
        strokeWidth="1.5"
        fill="#fff"
      />
      {secured ? (
        <path d="m24.5 34.5 6.6 6.6 13-14.4" strokeWidth="3.2" />
      ) : failed ? (
        <>
          <path d="M34 23v13" strokeWidth="3" />
          <circle cx="34" cy="43" r="2" fill="currentColor" stroke="none" />
        </>
      ) : (
        <>
          <path d="M28 31v-4a6 6 0 0 1 12 0v4" />
          <rect x="24" y="31" width="20" height="15" rx="3.5" fill="#d9e7ff" />
          <path d="M34 37v3" />
        </>
      )}
    </svg>
  );
}

export function SecurityReview({
  status,
  hasPassword,
  hasGoogle,
  busy,
  onDismiss,
  onSecure,
}: {
  status: 'securing' | 'secured' | 'failed' | null;
  hasPassword: boolean;
  hasGoogle: boolean;
  busy: boolean;
  onDismiss: () => void;
  onSecure: () => Promise<void>;
}): ReactNode {
  const secured = status === 'secured';
  const failed = status === 'failed';
  const title = secured
    ? 'Other devices signed out'
    : failed
      ? 'We couldn’t sign out other devices'
      : 'Was that sign-in yours?';
  const followUp = hasPassword
    ? 'Change your password below to finish.'
    : hasGoogle
      ? 'You can keep using Google to sign in.'
      : '';
  return (
    <section
      aria-labelledby="sign-in-review-heading"
      className={`security-review ${secured ? 'review-complete' : failed ? 'review-failed' : ''}`}
    >
      <ReviewShield secured={secured} failed={failed} />
      <div className="review-message" role={failed ? 'alert' : secured ? 'status' : undefined}>
        <h2 id="sign-in-review-heading" className="review-title">
          {title}
        </h2>
        <p className="review-copy">
          {secured
            ? `You’re still signed in here. ${followUp}`
            : failed
              ? 'Check your connection and try again. This will sign out every device except this one.'
              : 'If the device or location in your email looks unfamiliar, sign out all other devices. This one will stay signed in.'}
        </p>
      </div>
      {secured ? (
        !hasPassword && (
          <div className="review-actions">
            <button className="review-main" type="button" onClick={onDismiss}>
              Done
            </button>
          </div>
        )
      ) : (
        <div className="review-actions">
          <button
            className="review-main"
            type="button"
            onClick={() => void onSecure()}
            disabled={busy}
          >
            {failed && <AccountIcon kind="refresh" />}
            {status === 'securing'
              ? 'Signing out…'
              : failed
                ? 'Try again'
                : 'Sign out other devices'}
          </button>
          <button
            className="review-confirm"
            type="button"
            onClick={onDismiss}
            disabled={status === 'securing'}
          >
            That was me
          </button>
        </div>
      )}
    </section>
  );
}
