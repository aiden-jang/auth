import {
  minimumPasswordLength,
  passwordIssue as validatePassword,
} from '../../../shared/passwordPolicy';
import { useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { authApi } from '../lib/api';
import { returnAppFor, safeReturnTo } from '../lib/returnTo';
import { AuthCard, buttonClass, inputClass } from '../components/AuthCard';
import { PasswordInput } from '../components/PasswordInput';
import { PasswordStrength } from '../components/PasswordStrength';
import { Turnstile, turnstileEnabled } from '../components/Turnstile';
import { useTurnstile } from '../lib/useTurnstile';
import { GoogleSignIn } from '../components/GoogleSignIn';
import { EmailSuggestion } from '../components/EmailSuggestion';
import { reassurance } from '../lib/reassurance';

function ConfirmationIssue({ id, children }: { id: string; children: ReactNode }): ReactNode {
  return (
    <p id={id} role="alert" className="create-issue">
      <svg
        width="16"
        height="16"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        aria-hidden
      >
        <circle cx="10" cy="10" r="7.5" />
        <path strokeLinecap="round" d="M10 6.5V11m0 2.6v.1" />
      </svg>
      {children}
    </p>
  );
}

export function SignupPage(): ReactNode {
  const [params] = useSearchParams();
  const location = useLocation();
  const returnTo = params.get('return_to');
  const returnApp = returnAppFor(returnTo);
  const carriedEmail = (location.state as { email?: unknown } | null)?.email;
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState(typeof carriedEmail === 'string' ? carriedEmail : '');
  const [confirmEmail, setConfirmEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [checkEmail, setCheckEmail] = useState(false);
  const [checkPassword, setCheckPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const turnstile = useTurnstile();
  const signupRequest = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => signupRequest.current?.abort(), []);

  const withReturn = (p: string) =>
    returnTo ? `${p}?return_to=${encodeURIComponent(returnTo)}` : p;

  const sameEmail = email.trim().toLowerCase() === confirmEmail.trim().toLowerCase();
  const emailIssue = checkEmail && !!confirmEmail && !sameEmail;
  const passwordIssue = checkPassword && !!confirmPassword && password !== confirmPassword;

  async function onSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (signupRequest.current) return;
    if (!sameEmail) {
      setCheckEmail(true);
      e.currentTarget.querySelector<HTMLInputElement>('#confirm-email')?.focus();
      return;
    }
    if (password !== confirmPassword) {
      setCheckPassword(true);
      e.currentTarget.querySelector<HTMLInputElement>('#confirm-password')?.focus();
      return;
    }
    const issue = validatePassword(password);
    if (issue) {
      setError(issue);
      return;
    }
    const request = new AbortController();
    signupRequest.current = request;
    setError(null);
    setLoading(true);
    try {
      await authApi.register(
        email,
        password,
        displayName,
        turnstile.token,
        returnTo,
        request.signal,
      );
      if (request.signal.aborted) return;
      // replace: back should not return to a signup form for an account that now exists.
      window.location.replace(safeReturnTo(returnTo) ?? '/account');
    } catch (err) {
      if (request.signal.aborted) return;
      signupRequest.current = null;
      setError(err instanceof Error ? err.message : 'Could not create your account.');
      setLoading(false);
      turnstile.discard();
    }
  }

  return (
    <AuthCard
      bodyClassName="create-main"
      title="Create your account"
      subtitle={
        returnApp
          ? `You’ll return to ${returnApp.name.replace(/\.$/, '')} after signing up.`
          : 'One account for all of aidenjang’s apps.'
      }
      returnApp={returnApp}
      header={
        <p>
          Already have an account?{' '}
          <Link to={withReturn('/login')} state={{ email }}>
            Log in
          </Link>
        </p>
      }
      footer={
        <p>
          Already have an account?{' '}
          <Link
            to={withReturn('/login')}
            state={{ email }}
            className="font-medium text-accent hover:underline"
          >
            Log in
          </Link>
        </p>
      }
    >
      <GoogleSignIn returnTo={returnTo} />
      <form onSubmit={(e) => void onSubmit(e)}>
        <div className="create-entry">
          <label htmlFor="name">Name</label>
          <input
            id="name"
            name="name"
            className={inputClass}
            autoComplete="name"
            autoCapitalize="words"
            placeholder="Your name"
            value={displayName}
            onChange={(e) => {
              setDisplayName(e.target.value);
              setError(null);
            }}
            required
            autoFocus
            maxLength={80}
          />
        </div>

        <fieldset>
          <legend className="sr-only">Email and confirmation</legend>
          <div className="create-pair">
            <div className="create-entry">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                name="email"
                className={inputClass}
                type="email"
                autoComplete="email"
                inputMode="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="you@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setCheckEmail(false);
                  setError(null);
                }}
                onBlur={() => setCheckEmail(true)}
                required
              />
            </div>
            <div>
              <div className="create-entry">
                <label htmlFor="confirm-email">Confirm email</label>
                <input
                  id="confirm-email"
                  name="confirm-email"
                  className={inputClass}
                  type="email"
                  autoComplete="off"
                  inputMode="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="Re-enter email"
                  value={confirmEmail}
                  aria-invalid={emailIssue || undefined}
                  aria-describedby={emailIssue ? 'confirm-issue' : undefined}
                  onChange={(e) => {
                    setConfirmEmail(e.target.value);
                    setCheckEmail(false);
                    setError(null);
                  }}
                  onBlur={() => setCheckEmail(true)}
                  required
                />
              </div>
              {emailIssue && (
                <ConfirmationIssue id="confirm-issue">
                  Enter the same email in both fields.
                </ConfirmationIssue>
              )}
            </div>
          </div>
          <EmailSuggestion
            value={email}
            onAccept={(value) => {
              if (sameEmail) setConfirmEmail(value);
              setEmail(value);
              setError(null);
            }}
          />
        </fieldset>

        <fieldset className="create-passwords">
          <legend className="sr-only">Password and confirmation</legend>
          <div className="create-pair">
            <div className="create-entry" onBlur={() => setCheckPassword(true)}>
              <div className="create-label">
                <label htmlFor="password">Password</label>
                <span id="password-hint">15+ characters</span>
              </div>
              <PasswordInput
                id="password"
                name="password"
                autoComplete="new-password"
                placeholder="Create a password"
                value={password}
                describedBy="password-hint"
                onChange={(value) => {
                  setPassword(value);
                  setCheckPassword(false);
                  setError(null);
                }}
                required
                minLength={minimumPasswordLength}
              />
            </div>
            <div>
              <div className="create-entry" onBlur={() => setCheckPassword(true)}>
                <label htmlFor="confirm-password">Confirm password</label>
                <PasswordInput
                  id="confirm-password"
                  name="confirm-password"
                  autoComplete="new-password"
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  invalid={passwordIssue || undefined}
                  describedBy={passwordIssue ? 'confirm-password-issue' : undefined}
                  onChange={(value) => {
                    setConfirmPassword(value);
                    setCheckPassword(false);
                    setError(null);
                  }}
                  required
                  minLength={minimumPasswordLength}
                />
              </div>
              {passwordIssue && (
                <ConfirmationIssue id="confirm-password-issue">
                  Enter the same password in both fields.
                </ConfirmationIssue>
              )}
              {confirmPassword && password === confirmPassword && (
                <p className="mt-1 text-xs text-pos" role="status">
                  Passwords match.
                </p>
              )}
            </div>
          </div>
          <PasswordStrength value={password} />
        </fieldset>

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-neg/30 bg-neg/10 px-3 py-2 text-sm font-medium text-neg"
          >
            {error}
          </p>
        )}

        <Turnstile onToken={turnstile.setToken} resetSignal={turnstile.resetSignal} />

        <button
          className={buttonClass}
          disabled={loading || (turnstileEnabled && !turnstile.token)}
        >
          {loading ? 'Creating…' : 'Create account'}
          {!loading && (
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinejoin="round"
              strokeLinecap="round"
              aria-hidden
            >
              <path d="M4 12h16m-6-6 6 6-6 6" />
            </svg>
          )}
        </button>
        {loading && (
          <p role="status" className="text-center text-xs text-muted">
            {reassurance('signup')}
          </p>
        )}
      </form>
    </AuthCard>
  );
}
