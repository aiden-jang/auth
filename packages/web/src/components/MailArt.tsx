import type { ReactNode } from 'react';

export function MailArt(): ReactNode {
  return (
    <svg className="account-support-art" viewBox="0 0 80 72" fill="none" aria-hidden="true">
      <g stroke="#2d3c53" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m10 27 30-19 30 19v34H10Z" fill="#bccbdd" />
        <rect x="21" y="12" width="38" height="40" rx="4" fill="#e5ebf4" />
        <path d="M29 23h22M29 30h16" stroke="#667f9f" />
        <path d="m10 28 30 21 30-21v33H10Z" fill="#aacbfa" />
        <path d="m10 61 21-19m39 19L49 42" />
      </g>
    </svg>
  );
}
