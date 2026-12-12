import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useReturnFocus } from '../lib/useReturnFocus';
import { ApiError, authApi, type AuthUser } from '../lib/api';
import { AccountIcon } from './AccountIcon';
import { PasswordInput } from './PasswordInput';
import type { StepUp } from './StepUpPrompt';
import { forgetRecentAccount } from '../lib/recentAccount';
import { announceSessionChange } from '../lib/sessionChanges';

const confirmDeletionPath = '/account?delete=confirm#delete-account';

/* What this asks for depends on how the account signs in, and the server asks again either way --
   see the delete-account route for which proof it demands and why. */
export function DeleteAccount({
  user,
  guard,
}: {
  user: AuthUser;
  guard: StepUp['guard'];
}): ReactNode {
  const [showDelete, setShowDelete] = useState(
    () => new URLSearchParams(window.location.search).get('delete') === 'confirm',
  );
  const deleteTrigger = useRef<HTMLButtonElement>(null);
  useReturnFocus(showDelete, () => deleteTrigger.current);
  const [deletePw, setDeletePw] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<{ message: string; invalid: boolean } | null>(
    null,
  );
  const description = deleteError
    ? 'delete-warning delete-error'
    : user.hasPassword
      ? 'delete-warning'
      : 'delete-warning delete-hint';

  async function submitDelete(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (deleting) return;
    const trigger = (e.nativeEvent as SubmitEvent).submitter;
    setDeleting(true);
    setDeleteError(null);
    try {
      const deleted = await guard(
        'delete your account',
        async () => {
          await authApi.deleteAccount(
            user.hasPassword ? { password: deletePw } : { confirm: deleteConfirm },
          );
        },
        trigger,
        confirmDeletionPath,
      );
      if (!deleted) return;
      forgetRecentAccount(user.email);
      announceSessionChange();
      window.location.replace('/login');
    } catch (err) {
      const code = err instanceof ApiError ? err.code : null;
      setDeleteError({
        invalid: code === 'CONFIRM_MISMATCH' || code === 'INVALID_CREDENTIALS',
        message:
          code === 'CONFIRM_MISMATCH'
            ? 'The email addresses don’t match.'
            : err instanceof Error
              ? err.message
              : 'Could not delete your account.',
      });
    } finally {
      setDeleting(false);
    }
  }

  function closeDelete(): void {
    const url = new URL(window.location.href);
    if (url.searchParams.has('delete')) {
      url.searchParams.delete('delete');
      if (url.hash === '#delete-account') url.hash = 'account-data';
      window.history.replaceState(window.history.state, '', url);
    }
    setShowDelete(false);
    setDeleteError(null);
    setDeletePw('');
    setDeleteConfirm('');
  }

  return (
    <section
      id="delete-account"
      aria-label="Danger zone"
      className={showDelete ? 'danger expanded' : 'danger'}
    >
      <div className="danger-title">
        <span className="mark">
          <AccountIcon kind="trash" />
        </span>
        <h2>Delete account</h2>
      </div>
      <p className="danger-copy" id="delete-warning">
        This permanently deletes your account and signs you out of all apps.{' '}
        <strong>To erase app data, delete it in each app first.</strong>
      </p>
      {showDelete ? (
        <form onSubmit={(e) => void submitDelete(e)} className="confirm">
          {user.hasPassword ? (
            <>
              <label htmlFor="delete-password">Your password</label>
              <PasswordInput
                id="delete-password"
                autoComplete="current-password"
                placeholder="Enter your password"
                value={deletePw}
                describedBy={description}
                invalid={deleteError?.invalid}
                autoFocus
                onChange={(value) => {
                  setDeletePw(value);
                  setDeleteError(null);
                }}
                required
              />
            </>
          ) : (
            <>
              <label htmlFor="delete-confirm">
                Type <strong>{user.email}</strong> to confirm
              </label>
              <input
                id="delete-confirm"
                className="box"
                value={deleteConfirm}
                aria-describedby={description}
                aria-invalid={deleteError?.invalid}
                autoFocus
                onChange={(e) => {
                  setDeleteConfirm(e.target.value);
                  setDeleteError(null);
                }}
                inputMode="email"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="Email address"
                autoComplete="off"
                readOnly={deleting}
                required
              />
              {!deleteError && (
                <p className="small-note" id="delete-hint">
                  You may need to sign in again to confirm.
                </p>
              )}
            </>
          )}
          {deleteError && (
            <p role="alert" id="delete-error" className="invalid-text">
              <AccountIcon kind="error" />
              {deleteError.message}
            </p>
          )}
          <div className="actions">
            <button
              type="button"
              disabled={deleting}
              onClick={closeDelete}
              className="detail-action"
            >
              Cancel
            </button>
            <button type="submit" className="detail-action destructive" disabled={deleting}>
              <AccountIcon kind={deleting ? 'spin' : 'trash'} />
              {deleting ? 'Deleting...' : 'Delete my account'}
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          ref={deleteTrigger}
          onClick={() => setShowDelete(true)}
          aria-describedby="delete-warning"
          className="detail-action outline-red"
        >
          <AccountIcon kind="chevron" />
          Review deletion
        </button>
      )}
    </section>
  );
}
