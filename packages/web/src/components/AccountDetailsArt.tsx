import type { ReactNode } from 'react';

export function AccountDetailsArt({ section }: { section: 'profile' | 'data' }): ReactNode {
  return (
    <svg
      className="sheet-art"
      aria-hidden="true"
      viewBox="0 0 126 88"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d="M8 47C8 25 28 8 60 7c27-1 57 11 58 35 1 29-31 38-60 38C31 80 9 70 8 47Z"
        fill="#F1F5FF"
      />
      <path
        d="M13 24v8m-4-4h8m91-13v6m-3-3h6M20 67v5m-2.5-2.5h5"
        stroke="#84a3eb"
        strokeWidth="1.8"
      />
      <circle cx="119" cy="47" r="2" fill="#7094e7" />
      {section === 'profile' ? (
        <>
          <g transform="rotate(10 65 40)">
            <rect
              x="31"
              y="16"
              width="70"
              height="48"
              rx="8"
              fill="#a8c2ff"
              stroke="#668bdd"
              strokeWidth="1.6"
            />
            <path d="M32 27h68v7H32z" fill="#7b9fea" />
          </g>
          <g transform="rotate(-6 59 48)" stroke="#4063ae" strokeWidth="1.7">
            <rect x="23" y="22" width="73" height="50" rx="8" fill="white" />
            <circle cx="43" cy="40.5" r="6.7" fill="#adc8ff" />
            <path d="M32 60c0-5.5 4-10 11-10 6.6 0 11 4.5 11 10v1H32Z" fill="#80a7fc" />
            <path d="M62 38h22m-22 8h15m-15 8h10" stroke="#91a8d9" strokeWidth="3.2" />
          </g>
          <g transform="rotate(-4 89 61)" stroke="#224eb5" strokeWidth="1.6">
            <path d="m76 74 3-11 24-24a4 4 0 0 1 6 0l2 2a4 4 0 0 1 0 6L87 71Z" fill="#3769dc" />
            <path d="M79 63l8 8-11 3Z" fill="white" />
            <path d="m80 73-3-3-1 4Z" fill="#2b56c1" />
            <path d="m99 43 8 8" stroke="white" strokeWidth="2" />
          </g>
        </>
      ) : (
        <>
          <g stroke="#4063ae" strokeWidth="1.6">
            <path d="M25 67V26q0-6 6-6h17q3 0 6 4l3 4h37q7 0 7 7v32Z" fill="#7da6f6" />
            <g transform="rotate(7 66 34)">
              <rect x="41" y="16" width="52" height="45" rx="5" fill="#d1e1ff" />
            </g>
            <g transform="rotate(-5 60 39)">
              <rect x="35" y="13" width="51" height="51" rx="5" fill="white" />
              <path d="M44 23h18m-18 7h32" stroke="#9eb5e0" strokeWidth="3" />
            </g>
            <path
              d="M24 70 20 42a5 5 0 0 1 5-6h24q4 0 7 4l2 3h40q7 0 6 7l-4 18q-1 5-6 5H30q-5 0-6-3Z"
              fill="#bed4ff"
            />
            <path d="M35 55h14" strokeWidth="3" stroke="#5a80d7" />
          </g>
          <circle cx="94" cy="62" r="17.5" fill="#2857ce" stroke="white" strokeWidth="3" />
          <path d="M94 53v13m-5-5 5 5 5-5m-12 9h14" stroke="white" strokeWidth="2.1" />
        </>
      )}
    </svg>
  );
}
