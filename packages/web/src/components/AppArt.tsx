import type { ReactNode } from 'react';
import type { AppLink } from '../lib/apps';

const drawings: Record<AppLink['name'], ReactNode> = {
  worth: (
    <>
      <g transform="rotate(-10 49 37)">
        <rect x="26" y="14" width="41" height="46" rx="5" fill="var(--app-fill)" />
        <path d="M32 20h30M33 26h14" />
        <path d="M54 12v10l4-3 4 3V12" fill="var(--color-accent)" />
      </g>
      <g transform="rotate(10 62 43)">
        <rect x="38" y="23" width="44" height="35" rx="4" fill="white" />
        <path d="M45 49h30" opacity=".5" />
        <path d="M60 44s-9-5-9-10c0-5 6-6 9-2 3-4 9-3 9 2 0 5-9 10-9 10Z" fill="var(--app-fill)" />
      </g>
    </>
  ),
  owewell: (
    <>
      <g transform="rotate(9 60 36)">
        <path d="M38 13h36v48l-6-4-6 4-6-4-6 4-6-4-6 4Z" fill="white" />
        <path d="M45 23h11m8 0h3M45 29h8m11 0h3m-22 6h13m6 0h3m-22 7h22" />
        <path d="M60 49h7" strokeWidth="3" />
      </g>
      <circle cx="32" cy="46" r="14" fill="var(--app-fill)" />
      <circle cx="32" cy="46" r="10.5" strokeWidth="1.1" />
      <path d="M35.3 41.9c-7.7-2.1-8.3 3.8-3.4 4 4.9.3 4.1 6.1-3.6 4.1m3.6-11.2v14.5" />
    </>
  ),
  bloomnote: (
    <>
      <g transform="rotate(-8 51 37)">
        <path d="M24 30 49 12l27 18v28H24Z" fill="var(--app-fill)" />
        <path
          d="M51 43 42 23m11 20 12-23M42 37C28 37 28 26 28 26c7 0 14 3 14 11Zm16 0q2-11 14-11-3 11-14 11"
          fill="white"
        />
        <path
          d="M37 17c-7-11 7-14 7-4 8-8 16 6 4 8 6 11-10 12-9 2-9 7-13-8-2-6Z"
          fill="var(--app-fill)"
        />
        <circle cx="41.5" cy="18.5" r="2.5" fill="white" />
        <path d="m58 10 5 5 3-6 3 7 6-3c-1 16-19 15-17-3Z" fill="white" />
        <path d="M24 30 50 46 76 30v28H24Z" fill="white" />
        <path d="m24 57 20-14m32 14L56 43" />
      </g>
    </>
  ),
  wherever: (
    <>
      <ellipse cx="51" cy="52" rx="32" ry="7" fill="white" />
      <path d="M25 46a26 26 0 0 1 52 0Z" fill="var(--app-fill)" />
      <path d="M34 37c1-5 6-9 10-10" stroke="white" strokeWidth="4" />
      <circle cx="51" cy="16" r="4" fill="white" />
      <rect x="19" y="45" width="64" height="6" rx="3" fill="white" />
      <path d="M72 21c-7-5 4-6-1-11M80 26c-5-4 3-5 0-9" />
    </>
  ),
  mrrp: (
    <>
      <path d="M17 56c5-12 15 4 4 6-6 1-9-7-1-10 5-2 11 0 15-3" />
      <circle cx="46" cy="42" r="18" fill="var(--app-fill)" />
      <path d="M30 50c2-13 15-23 28-21M34 55c1-11 17-24 28-21m-22 24c2-10 16-19 24-19M31 33l5 3m1-9 6 5m5 15 8 10m-2-14 8 8m-18 1 5 8" />
      <g transform="rotate(24 71 19)" fill="white">
        <ellipse cx="58" cy="20" rx="3.5" ry="4.5" />
        <ellipse cx="66" cy="12" rx="3.8" ry="5" />
        <ellipse cx="76" cy="12" rx="3.8" ry="5" />
        <ellipse cx="84" cy="20" rx="3.5" ry="4.5" />
        <path d="M63 24q8-12 16 0c5 7-1 10-5 8q-3-1-6 0c-5 2-10-2-5-8Z" fill="var(--app-fill)" />
      </g>
    </>
  ),
  iguess: (
    <>
      <path d="M15 51q9-18 13-12 2 4-6 15C9 72 51 36 39 55q-3 5 12 3" strokeWidth="2.2" />
      <g transform="rotate(37 60 35)">
        <path d="M52 11q0-3 3-3h10q3 0 3 3v37L60 62l-8-14Z" fill="white" />
        <path d="M52 21h16v27l-4-2-4 2-4-2-4 2Z" fill="var(--app-fill)" />
        <path d="M52 16h16m-9 6v25" />
        <path d="M57 57h6l-3 5Z" fill="var(--color-accent)" />
      </g>
      <path d="m30 8 2 7 7 2-7 2-2 7-2-7-7-2 7-2Z" fill="white" />
    </>
  ),
  'meanwhile.': (
    <>
      <g transform="rotate(-24 53 36)">
        <circle cx="53" cy="36" r="25" fill="var(--app-fill)" />
        <ellipse cx="53" cy="36" rx="12" ry="25" />
        <path d="M28 36h50M32 23q22 7 42 0M32 49q22-7 42 0M53 11v50" opacity=".84" />
      </g>
      <path d="M29 34C2 55 16 65 55 49s47-37 20-31" stroke="white" strokeWidth="6" />
      <path d="M29 34C2 55 16 65 55 49s47-37 20-31" />
      <circle cx="82" cy="33" r="4.5" fill="white" />
    </>
  ),
};

export function AppArt({ name }: { name: AppLink['name'] }): ReactNode {
  return (
    <svg
      className="tile-drawing"
      aria-hidden="true"
      viewBox="0 0 104 72"
      fill="none"
      stroke="var(--app-stroke)"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g fill="var(--app-fill)" stroke="none" opacity=".6">
        <ellipse cx="52" cy="37" rx="41" ry="26" transform="rotate(-12 52 37)" />
      </g>
      <path d="M13 23h7m-3.5-3.5v7M83 55h7m-3.5-3.5v7" strokeWidth="1.4" />
      <circle cx="24" cy="12" r="1.6" fill="var(--app-stroke)" stroke="none" />
      {drawings[name]}
    </svg>
  );
}
