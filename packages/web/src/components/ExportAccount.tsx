import { useEffect, useState, type ReactNode } from 'react';
import { authApi } from '../lib/api';
import { AccountIcon } from './AccountIcon';

const contents = [
  'Profile',
  'Sign-in methods',
  'Passkey details',
  'Active devices',
  'Security history',
];
const actions = {
  ready: { icon: 'download', label: 'Download JSON', style: 'primary' },
  preparing: { icon: 'spin', label: 'Preparing…', style: 'waiting' },
  started: { icon: 'check', label: 'Download started', style: 'done' },
  failed: { icon: 'refresh', label: 'Try again', style: 'primary' },
} as const;

export function ExportAccount(): ReactNode {
  const [status, setStatus] = useState<keyof typeof actions>('ready');
  const action = actions[status];
  const disabled = status === 'preparing' || status === 'started';

  useEffect(() => {
    if (status !== 'started') return;
    const timer = window.setTimeout(() => setStatus('ready'), 2200);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function downloadAccountData(): Promise<void> {
    if (disabled) return;
    setStatus('preparing');
    try {
      const data = await authApi.exportAccount();
      const href = URL.createObjectURL(
        new Blob([`${JSON.stringify(data, null, 2)}\n`], {
          type: 'application/json;charset=utf-8',
        }),
      );
      const link = document.createElement('a');
      link.href = href;
      link.download = `aidenjang-account-${data.exportedAt.slice(0, 10)}.json`;
      document.body.appendChild(link);
      try {
        link.click();
        setStatus('started');
      } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(href), 0);
      }
    } catch {
      setStatus('failed');
    }
  }

  return (
    <section aria-label="Your data" id="account-data" className="hub-section line export-area">
      <span className="mark">
        <AccountIcon kind="file" />
      </span>
      <div className="export-title">
        <h2 id="your-data-heading">Account export</h2>
        <p>One JSON file</p>
      </div>
      <div className="export-contents">
        <ul className="included" aria-label="Included in the export">
          {contents.map((item) => (
            <li key={item}>
              <AccountIcon kind="tick" />
              {item}
            </li>
          ))}
        </ul>
        <p className="excluded">
          <AccountIcon kind="lock" />
          <span>Excludes passwords, session tokens and app data.</span>
        </p>
      </div>
      {status === 'failed' && (
        <p role="alert" id="export-error" className="message error">
          <AccountIcon kind="error" />
          <span>Couldn’t prepare your file. Try again in a moment.</span>
        </p>
      )}
      <button
        type="button"
        onClick={() => void downloadAccountData()}
        disabled={disabled}
        aria-live="polite"
        aria-atomic="true"
        aria-describedby={status === 'failed' ? 'export-error' : undefined}
        className={`detail-action ${action.style}`}
      >
        <AccountIcon kind={action.icon} />
        {action.label}
      </button>
    </section>
  );
}
