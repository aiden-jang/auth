import { useId, type ReactNode } from 'react';
import { AccountIcon } from './AccountIcon';

export function SignInMethod({
  name,
  mark,
  active,
  status,
  action,
  children,
}: {
  name: string;
  mark: ReactNode;
  active?: boolean;
  status: string | null;
  action: ReactNode;
  children?: ReactNode;
}): ReactNode {
  const heading = useId();
  return (
    <section className="sign-in-method" aria-labelledby={heading}>
      <div className="method-head">
        <span className="method-mark">{mark}</span>
        <div className="method-label">
          <h2 id={heading}>{name}</h2>
          {status && (
            <p className={active ? 'method-positive' : undefined}>
              {active && <AccountIcon kind="check" />}
              {status}
            </p>
          )}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function MethodNotice({
  tone,
  children,
}: {
  tone: 'info' | 'success' | 'error';
  children: ReactNode;
}): ReactNode {
  return (
    <div className="method-notice" data-tone={tone} role={tone === 'error' ? 'alert' : 'status'}>
      <AccountIcon kind={tone === 'success' ? 'check' : tone} />
      <span>{children}</span>
    </div>
  );
}
