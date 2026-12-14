import type { ReactNode } from 'react';

export function LauncherArt(): ReactNode {
  return (
    <svg
      className="launcher-art"
      viewBox="0 0 110 75"
      fill="none"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <ellipse cx="55" cy="38" rx="49" ry="29" transform="rotate(-12 55 38)" fill="#f1f5ff" />
      <g stroke="#779bef" strokeWidth="1.5">
        <path d="M11 29h8m-4-4v8m74-17h7m-3.5-3.5v7M82 60h5m-2.5-2.5v5" />
        <g transform="rotate(-12 52 39)">
          <rect x="29" y="14" width="45" height="46" rx="9" fill="#bfd0ff" />
          <rect x="35" y="20" width="45" height="46" rx="9" fill="white" stroke="#4974db" />
          <g fill="#cddfff" stroke="#5b88e9">
            <rect x="42" y="27" width="12" height="12" rx="3" />
            <rect x="42" y="46" width="12" height="12" rx="3" />
            <rect x="61" y="46" width="12" height="12" rx="3" />
          </g>
        </g>
        <rect
          x="63"
          y="9"
          width="19"
          height="19"
          rx="5"
          transform="rotate(15 72 19)"
          fill="#3260da"
          stroke="#2350be"
        />
        <path d="m69 22 7-7m-6 0h6v6" stroke="white" strokeWidth="1.9" />
      </g>
    </svg>
  );
}

export function ConnectionArt(): ReactNode {
  return (
    <svg
      width="74"
      height="64"
      viewBox="0 0 80 68"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="38" cy="33" r="29" fill="#fff3db" />
      <g stroke="#b77131" strokeWidth="3.2">
        <path d="M13 25c12-11 25-13 38-9m9 5 5 4M21 34a28 28 0 0 1 19-6m10 3 7 3M30 43l2-1m10-1q3 0 7 3" />
        <path d="m16 57 45-47" stroke="white" strokeWidth="8" />
        <path d="m16 57 45-47" />
      </g>
      <circle cx="39" cy="52" r="3.4" fill="#b77131" />
    </svg>
  );
}
