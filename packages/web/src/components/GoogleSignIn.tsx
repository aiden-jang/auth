import type { ReactNode } from 'react';
import { GoogleMark } from './GoogleMark';
import { AccountIcon } from './AccountIcon';
import { googleEnabled, googleLoginUrl } from '../lib/api';

/**
 * "Continue with Google" — a full-page redirect (no embedded SDK, so no CSP changes) plus an "or"
 * divider. Renders nothing unless the build opts in via VITE_GOOGLE_ENABLED.
 */
export function GoogleSignIn({
  returnTo,
  returning = false,
}: {
  returnTo?: string | null;
  returning?: boolean;
}): ReactNode {
  if (!googleEnabled) return null;
  return (
    <>
      <a
        href={googleLoginUrl(returnTo)}
        className="auth-google flex w-full items-center justify-center gap-2 border bg-card px-4 py-2.5 text-sm font-medium text-ink transition-colors"
      >
        <GoogleMark className="h-4 w-4" />
        Continue with Google
        {returning && <AccountIcon kind="arrow" />}
      </a>
      {!returning && (
        <div className="my-5 flex items-center gap-3 text-xs text-muted">
          <span className="h-px flex-1 bg-line" />
          or use your email
          <span className="h-px flex-1 bg-line" />
        </div>
      )}
    </>
  );
}
