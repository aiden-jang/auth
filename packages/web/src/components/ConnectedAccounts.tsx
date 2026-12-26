import type { StepUp } from './StepUpPrompt';
import { useState, type ReactNode } from 'react';
import { authApi, type AuthUser } from '../lib/api';
import { GoogleMark } from './GoogleMark';
import { SignInMethod, MethodNotice } from './SignInMethod';

export type GoogleFeedback = { tone: 'success' | 'error'; text: string } | null;

export function ConnectedAccounts({
  user,
  googleMsg,
  setGoogleMsg,
  guard,
  onDisconnected,
}: {
  user: AuthUser;
  googleMsg: GoogleFeedback;
  setGoogleMsg: (message: GoogleFeedback) => void;
  guard: StepUp['guard'];
  onDisconnected: () => void;
}): ReactNode {
  const [disconnecting, setDisconnecting] = useState(false);
  const locked = user.hasGoogle && !user.hasPassword;

  async function connect(trigger: HTMLButtonElement) {
    setDisconnecting(true);
    setGoogleMsg(null);
    try {
      await guard(
        'connect Google',
        async () => {
          const { url } = await authApi.connectGoogle();
          window.location.assign(url);
        },
        trigger,
      );
    } catch (err) {
      setGoogleMsg({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not connect Google.',
      });
    } finally {
      setDisconnecting(false);
    }
  }

  async function disconnectGoogle(trigger: HTMLButtonElement): Promise<void> {
    setDisconnecting(true);
    setGoogleMsg(null);
    try {
      await guard(
        'unlink Google',
        async () => {
          await authApi.disconnectGoogle();
          onDisconnected();
          setGoogleMsg({
            tone: 'success',
            text: 'Google disconnected. You can still sign in with your email and password.',
          });
        },
        trigger,
      );
    } catch (err) {
      setGoogleMsg({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not disconnect Google.',
      });
    } finally {
      setDisconnecting(false);
    }
  }

  return (
    <SignInMethod
      name="Google"
      mark={<GoogleMark className="google-mark" />}
      active={user.hasGoogle}
      status={user.hasGoogle ? 'Connected' : 'Not connected'}
      action={
        !user.hasGoogle ? (
          <button
            type="button"
            disabled={disconnecting}
            onClick={(event) => void connect(event.currentTarget)}
            className="method-action method-accent"
          >
            Connect
          </button>
        ) : (
          !locked && (
            <button
              type="button"
              onClick={(event) => void disconnectGoogle(event.currentTarget)}
              disabled={disconnecting}
              className="method-action"
            >
              {disconnecting ? 'Disconnecting…' : 'Disconnect'}
            </button>
          )
        )
      }
    >
      {locked && (
        <MethodNotice tone="info">Set a password before disconnecting Google.</MethodNotice>
      )}
      {googleMsg && <MethodNotice tone={googleMsg.tone}>{googleMsg.text}</MethodNotice>}
    </SignInMethod>
  );
}
