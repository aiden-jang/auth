import {
  minimumPasswordLength,
  passwordIssue as validatePassword,
} from '../../../shared/passwordPolicy';
import type { StepUp } from './StepUpPrompt';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useReturnFocus } from '../lib/useReturnFocus';
import { authApi, type AuthUser } from '../lib/api';
import { AccountIcon } from './AccountIcon';
import { PasswordInput } from './PasswordInput';
import { PasswordStrength } from './PasswordStrength';
import { MethodNotice, SignInMethod } from './SignInMethod';
import '../password-editor.css';

export function PasswordSection({
  user,
  secured,
  changingPw,
  setChangingPw,
  pwDone,
  setPwDone,
  guard,
  onPasswordAdded,
  onFinished,
}: {
  user: AuthUser;
  secured: boolean;
  changingPw: boolean;
  setChangingPw: (open: boolean) => void;
  pwDone: boolean;
  setPwDone: (done: boolean) => void;
  guard: StepUp['guard'];
  onPasswordAdded: () => void;
  onFinished: () => void;
}): ReactNode {
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState<{ message: string; mismatch?: boolean } | null>(null);
  const [pwWasSet, setPwWasSet] = useState(false);
  const editPassword = useRef<HTMLButtonElement>(null);
  useReturnFocus(changingPw, () => editPassword.current);

  function resetPwForm(): void {
    setCurPw('');
    setNewPw('');
    setConfirmPw('');
    setPwError(null);
  }

  async function submitPassword(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (pwSaving) return;
    const trigger = (e.nativeEvent as SubmitEvent).submitter;
    if (newPw !== confirmPw) {
      setPwError({ message: 'Enter the same password in both fields.', mismatch: true });
      e.currentTarget.querySelector<HTMLInputElement>('#confirm-new-password')?.focus();
      return;
    }
    const issue = validatePassword(newPw);
    if (issue) {
      setPwError({ message: issue });
      return;
    }
    setPwSaving(true);
    setPwError(null);
    try {
      if (user.hasPassword) {
        // Changing a password already proves you know the old one, so it needs no extra step.
        await authApi.changePassword(curPw, newPw);
        setPwWasSet(false);
      } else {
        const completed = await guard(
          'add a password',
          async () => {
            await authApi.setPassword(newPw);
            onPasswordAdded();
            setPwWasSet(true);
          },
          trigger,
        );
        if (!completed) return;
      }
      setChangingPw(false);
      resetPwForm();
      setPwDone(true);
      onFinished();
    } catch (err) {
      setPwError({
        message:
          err instanceof Error
            ? err.message
            : user.hasPassword
              ? 'Could not change your password.'
              : 'Could not set your password.',
      });
    } finally {
      setPwSaving(false);
    }
  }

  if (!changingPw) {
    return (
      <SignInMethod
        name="Password"
        mark={<AccountIcon kind="lock" />}
        status={user.hasPassword ? 'Set' : 'Not set'}
        active={user.hasPassword}
        action={
          <button
            type="button"
            ref={editPassword}
            aria-label={user.hasPassword ? 'Change password' : undefined}
            onClick={() => {
              setPwDone(false);
              setChangingPw(true);
            }}
            className={user.hasPassword ? 'method-action' : 'method-action method-accent'}
          >
            {user.hasPassword ? (
              <>
                <AccountIcon kind="edit" />
                Change
              </>
            ) : (
              'Set password'
            )}
          </button>
        }
      >
        {pwDone && (
          <MethodNotice tone="success">
            {pwWasSet
              ? 'Password set. You can now sign in with your email and password.'
              : 'Password changed. Other devices were signed out.'}
          </MethodNotice>
        )}
      </SignInMethod>
    );
  }

  return (
    <form
      aria-labelledby="account-page-heading"
      className="password-editor"
      onSubmit={(e) => void submitPassword(e)}
      onChange={() => setPwError(null)}
    >
      {user.hasPassword && (
        <div className="password-entry">
          <label htmlFor="current-password">Current password</label>
          <PasswordInput
            id="current-password"
            autoComplete="current-password"
            placeholder="Enter your current password"
            value={curPw}
            onChange={setCurPw}
            required
            autoFocus
          />
        </div>
      )}
      <div className="password-pair">
        <div>
          <div className="password-entry">
            <div className="password-caption">
              <label htmlFor="new-password">New password</label>
              <span id="password-length">15+ characters</span>
            </div>
            <PasswordInput
              id="new-password"
              autoComplete="new-password"
              placeholder="Create a password"
              value={newPw}
              onChange={setNewPw}
              describedBy="password-length"
              required
              minLength={minimumPasswordLength}
              autoFocus={!user.hasPassword}
            />
          </div>
          <PasswordStrength value={newPw} compact />
        </div>
        <div>
          <div className="password-entry">
            <label htmlFor="confirm-new-password">Confirm new password</label>
            <PasswordInput
              id="confirm-new-password"
              autoComplete="new-password"
              placeholder="Re-enter your password"
              value={confirmPw}
              onChange={setConfirmPw}
              required
              minLength={minimumPasswordLength}
              invalid={pwError?.mismatch}
              describedBy={pwError?.mismatch ? 'password-mismatch' : undefined}
            />
          </div>
          {pwError?.mismatch && (
            <p id="password-mismatch" className="password-help" role="alert">
              <AccountIcon kind="error" />
              {pwError.message}
            </p>
          )}
        </div>
      </div>
      {pwError && !pwError.mismatch && <MethodNotice tone="error">{pwError.message}</MethodNotice>}
      {!secured && (
        <p className="password-sessions">
          <AccountIcon kind="info" />
          Other devices will be signed out. You’ll stay signed in here.
        </p>
      )}
      <div className="password-controls">
        <button
          type="button"
          className="method-action"
          disabled={pwSaving}
          onClick={() => {
            setChangingPw(false);
            resetPwForm();
          }}
        >
          Cancel
        </button>
        <button type="submit" className="method-action method-primary" disabled={pwSaving}>
          {pwSaving ? 'Saving…' : user.hasPassword ? 'Update password' : 'Set password'}
        </button>
      </div>
    </form>
  );
}
