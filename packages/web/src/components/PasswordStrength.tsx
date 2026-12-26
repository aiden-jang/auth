import type { ReactNode } from 'react';
import { minimumPasswordLength, passwordIssue } from '../../../shared/passwordPolicy';

export function PasswordStrength({
  value,
  compact = false,
}: {
  value: string;
  compact?: boolean;
}): ReactNode {
  if (!value) return null;
  const count = Array.from(value).length;
  const issue = passwordIssue(value);
  const left = minimumPasswordLength - count;
  const message =
    left > 0
      ? left + ' more character' + (left === 1 ? '' : 's') + ' needed'
      : (issue ?? 'Meets password requirements');
  return (
    <div className={compact ? 'mt-2 flex items-center gap-2.5' : 'mt-2'} aria-live="polite">
      <div className="flex flex-1 gap-1" aria-hidden>
        {[1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className="h-1 flex-1 rounded-full transition-colors"
            style={{
              background:
                i * minimumPasswordLength > 4 * count
                  ? 'var(--color-line)'
                  : left > 0
                    ? 'var(--color-accent)'
                    : issue
                      ? 'var(--color-neg)'
                      : 'var(--color-pos)',
            }}
          />
        ))}
      </div>
      <p
        className={
          (compact ? 'text-xs ' : 'mt-1.5 text-xs ') +
          (left > 0 ? 'text-muted' : issue ? 'text-neg' : 'text-pos')
        }
      >
        {message}
      </p>
    </div>
  );
}
