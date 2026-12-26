import { useEffect, useRef, useState } from 'react';
import { authApi, type AuthUser } from '../lib/api';
import { maskEmail } from '../lib/recentAccount';

export function ContinueSession({
  destination,
  user,
  onSwitch,
}: {
  destination: string;
  user: AuthUser;
  onSwitch: () => void;
}) {
  const [current, setCurrent] = useState(user);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  async function proceed(id: string) {
    if (checking) return;
    setChecking(true);
    try {
      const { user } = await authApi.me();
      if (!active.current) return;
      if (user.id === id) {
        window.location.replace(destination);
        return;
      }
      setCurrent(user);
      setError('Your account changed. Check the address before continuing.');
    } catch {
      setError('Could not confirm this session. Try again or sign in below.');
    } finally {
      setChecking(false);
    }
  }
  return (
    <div className="mb-4">
      <button
        type="button"
        className="btn-primary w-full break-all rounded-xl px-4 py-3 text-sm font-medium"
        disabled={checking}
        onClick={() => void proceed(current.id)}
      >
        {checking ? 'Checking…' : 'Continue as ' + maskEmail(current.email)}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-neg">
          {error}
        </p>
      )}
      <button
        type="button"
        className="mt-2 w-full text-center text-sm font-medium text-accent"
        disabled={checking}
        onClick={onSwitch}
      >
        Use a different account
      </button>
    </div>
  );
}
