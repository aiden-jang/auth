import type { ReactNode } from 'react';

export function IdentityArt(): ReactNode {
  return (
    <svg
      className="identity-art"
      viewBox="0 0 68 54"
      width="68"
      height="54"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <g transform="rotate(-9 27 24)" strokeWidth="1.8">
        <rect x="3" y="7" width="47" height="32" rx="6" fill="#eef4ff" stroke="#6488df" />
        <circle cx="16" cy="19" r="3.5" fill="white" stroke="#2857ce" />
        <path d="M10 30c0-6.8 12-6.8 12 0" stroke="#2857ce" />
        <path d="M28 18h14m-14 5h9m-9 5h5" stroke="#8ba9ee" />
      </g>
      <path d="M41 30v-6a8 8 0 0 1 16 0v6" stroke="#fff" strokeWidth="7" />
      <path d="M41 30v-6a8 8 0 0 1 16 0v6" stroke="#2857ce" strokeWidth="2.4" />
      <rect
        x="35"
        y="28"
        width="28"
        height="22"
        rx="5"
        fill="#dfeaff"
        stroke="white"
        strokeWidth="6"
      />
      <rect
        x="35"
        y="28"
        width="28"
        height="22"
        rx="5"
        fill="#dfeaff"
        stroke="#2857ce"
        strokeWidth="2"
      />
      <circle cx="49" cy="37.5" r="2.6" fill="#2857ce" />
      <path d="M49 39v3.5" stroke="#2857ce" strokeWidth="2.4" />
    </svg>
  );
}
