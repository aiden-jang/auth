import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { inputClass } from './AuthCard';

interface PasswordInputProps {
  id?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  /** Password managers: "current-password" for login, "new-password" for signup/reset. */
  autoComplete?: 'current-password' | 'new-password';
  placeholder?: string;
  required?: boolean;
  autoFocus?: boolean;
  minLength?: number;
  describedBy?: string | undefined;
  invalid?: boolean | undefined;
}

/**
 * Password field with a show/hide toggle. Shared across login, signup, and
 * reset so the toggle behaves identically everywhere and password managers
 * get the right autocomplete hint.
 */
export function PasswordInput({
  id,
  name,
  value,
  onChange,
  autoComplete = 'current-password',
  placeholder = 'Password',
  required,
  autoFocus,
  minLength,
  describedBy,
  invalid,
}: PasswordInputProps): ReactNode {
  const inputRef = useRef<HTMLInputElement>(null);
  const [show, setShow] = useState(false);
  const [capsOn, setCapsOn] = useState(false);
  const [focused, setFocused] = useState(false);

  const trackCaps = (e: KeyboardEvent<HTMLInputElement>): void =>
    setCapsOn(e.getModifierState('CapsLock'));

  return (
    <>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          name={name}
          type={show ? 'text' : 'password'}
          className={`${inputClass} pr-11`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyUp={trackCaps}
          onKeyDown={trackCaps}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          spellCheck={false}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete={autoComplete}
          placeholder={placeholder}
          required={required}
          autoFocus={autoFocus}
          minLength={minLength}
          aria-describedby={describedBy}
          aria-invalid={invalid}
        />
        <button
          type="button"
          onClick={() => {
            const input = inputRef.current;
            const start = input?.selectionStart ?? 0;
            const end = input?.selectionEnd ?? start;
            const direction = input?.selectionDirection ?? 'none';
            setShow((current) => !current);
            requestAnimationFrame(() => {
              if (!input?.isConnected) return;
              input.focus({ preventScroll: true });
              input.setSelectionRange(start, end, direction);
            });
          }}
          aria-label={show ? 'Hide password' : 'Show password'}
          aria-pressed={show}
          className="absolute inset-y-0 right-0 grid w-11 cursor-pointer place-items-center text-muted transition hover:text-ink"
        >
          {show ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path
                d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.4 5.2A9.5 9.5 0 0112 5c5 0 9 4.5 9 7-.4 1-1.2 2.2-2.4 3.3M6.1 6.6C3.9 8 2.4 10 2 12c.7 1.9 3.5 6 10 6 1.2 0 2.3-.2 3.3-.5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path
                d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.6" />
            </svg>
          )}
        </button>
      </div>
      {capsOn && focused && (
        <p className="mt-1.5 text-xs font-medium text-accent" role="status">
          Caps Lock is on
        </p>
      )}
    </>
  );
}
