import {
  minimumPasswordLength,
  passwordIssue as validatePassword,
} from '../../../shared/passwordPolicy';
import { useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { returnAppFor, safeReturnTo } from '../lib/returnTo';
import { ApiError, authApi } from '../lib/api';
import { AuthCard, buttonClass, labelClass } from '../components/AuthCard';
import { AccountIcon } from '../components/AccountIcon';
import { PasswordInput } from '../components/PasswordInput';
import { PasswordStrength } from '../components/PasswordStrength';
import { announceSessionChange } from '../lib/sessionChanges';

export function ResetPasswordPage(): ReactNode {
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
  const withReturn = (path: string): string =>
    returnTo ? `${path}?return_to=${encodeURIComponent(returnTo)}` : path;
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [invalidLink, setInvalidLink] = useState(false);
  const freshLink = useRef<HTMLAnchorElement>(null);
  useLayoutEffect(() => {
    if (invalidLink) freshLink.current?.focus();
  }, [invalidLink]);

  async function onSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!token || loading || invalidLink) return;
    if (password !== confirmPassword) {
      setError('Those passwords do not match.');
      return;
    }
    const issue = validatePassword(password);
    if (issue) {
      setError(issue);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await authApi.reset(token, password);
      announceSessionChange();
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'INVALID_TOKEN') {
        setInvalidLink(true);
        setPassword('');
        setConfirmPassword('');
      }
      setError(err instanceof Error ? err.message : 'Could not reset your password.');
      setLoading(false);
    }
  }

  if (!token || invalidLink) {
    return (
      <AuthCard title="Reset your password" returnApp={returnApp}>
        <p
          role={invalidLink ? 'alert' : undefined}
          className={invalidLink ? 'text-sm text-neg' : 'text-sm text-muted'}
        >
          {invalidLink ? error : 'This reset link is incomplete. Request a fresh link below.'}
        </p>
        <Link
          ref={freshLink}
          to={withReturn('/forgot-password')}
          className={`${buttonClass} mt-4 block text-center no-underline`}
        >
          Request a new reset link
        </Link>
      </AuthCard>
    );
  }

  if (done) {
    return (
      <AuthCard title="Password updated" outcome="updated">
        <p className="outcome-message" role="status">
          You’ve been signed out on all devices. Sign in again, then review your passkeys and
          connected accounts.
        </p>
        <Link to={withReturn('/login')} className="follow-up btn-primary">
          Sign in <AccountIcon kind="forward" />
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Choose a new password" returnApp={returnApp}>
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
        <div>
          <label htmlFor="password" className={labelClass}>
            New password
          </label>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="new-password"
            placeholder="15+ characters"
            value={password}
            onChange={(value) => {
              setPassword(value);
              if (!invalidLink) setError(null);
            }}
            required
            minLength={minimumPasswordLength}
            autoFocus
          />
          <PasswordStrength value={password} />
        </div>

        <div>
          <label htmlFor="confirm-password" className={labelClass}>
            Confirm new password
          </label>
          <PasswordInput
            id="confirm-password"
            name="confirm-password"
            autoComplete="new-password"
            placeholder="Re-enter password"
            value={confirmPassword}
            onChange={(value) => {
              setConfirmPassword(value);
              if (!invalidLink) setError(null);
            }}
            required
            minLength={minimumPasswordLength}
          />
          {confirmPassword &&
            (password !== confirmPassword ? (
              <p className="mt-1 text-xs text-neg">Passwords do not match.</p>
            ) : (
              <p className="mt-1 text-xs text-pos" role="status">
                Passwords match.
              </p>
            ))}
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-neg/30 bg-neg/10 px-3 py-2 text-sm font-medium text-neg"
          >
            {error}
          </p>
        )}

        <button className={buttonClass} disabled={loading}>
          {loading ? 'Saving...' : 'Set new password'}
        </button>
      </form>
    </AuthCard>
  );
}
