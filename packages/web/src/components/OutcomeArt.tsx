import type { ReactNode } from 'react';

const success = { color: '#237550', path: 'M73 60l4 4 8-9' };
const badges = {
  updated: success,
  verified: success,
  sent: { color: '#2857ce', path: 'M73 60h12m-5-5 5 5-5 5' },
  expired: { color: '#a85b21', path: 'M79 53v7l4 3' },
};
export type Outcome = keyof typeof badges;

export function OutcomeArt({ kind }: { kind: Outcome }): ReactNode {
  const badge = badges[kind];
  return (
    <svg
      className="story-art"
      width="104"
      height="82"
      viewBox="0 0 106 84"
      fill="none"
      aria-hidden="true"
    >
      <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7">
        <path d="M16 60l-4 5m5-54 3 4m-12 9h6M82 8l-4 6m9 6 6-2" stroke="#a2bbed" />
        {kind === 'updated' ? (
          <g stroke="#244883">
            <rect x="28" y="29" width="49" height="37" rx="9" fill="#cfdeff" />
            <path d="M39 29v-6a14 14 0 0 1 28 0v6" strokeWidth="6" stroke="#7595dc" />
            <circle cx="52" cy="46" r="4" fill="#fff" />
            <path d="M52 50v6" />
          </g>
        ) : (
          <g stroke="#34578c">
            <path d="M20 32 47 12a6 6 0 0 1 7 0l28 20v33H20z" fill="#a7bef1" />
            <rect x="29" y="16" width="44" height="39" rx="5" fill="#fbfdff" />
            <path d="M38 25h23m-23 7h17" stroke="#8da7d9" />
            <path d="m20 32 31 20 31-20v30a5 5 0 0 1-5 5H25a5 5 0 0 1-5-5Z" fill="#d8e6ff" />
            <path d="m22 65 21-17m36 17L59 48" stroke="#557ab8" />
          </g>
        )}
        <circle cx="79" cy="60" r="16" fill="#fff" />
        <circle cx="79" cy="60" r="13" fill={badge.color} />
        <path stroke="#fff" strokeWidth="2.15" d={badge.path} />
      </g>
    </svg>
  );
}
