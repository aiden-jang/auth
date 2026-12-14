import type { ReactNode } from 'react';

export function LogoutArt({ failed }: { failed: boolean }): ReactNode {
  return (
    <svg className="exit-art" viewBox="0 0 106 90" fill="none" aria-hidden="true">
      <ellipse cx="51" cy="44" rx="43" ry="36" fill="#f1f5ff" />
      <g strokeLinecap="round" strokeLinejoin="round">
        <path
          d="M9 24h8m-4-4v8m72-13h6m-3-3v6M11 69h12m51 0h9"
          stroke="#96b3ee"
          strokeWidth="1.7"
        />
        <g stroke="#4971bd" strokeWidth="1.9">
          <path d="M27 69V20a5 5 0 0 1 5-5h36a5 5 0 0 1 5 5v49Z" fill="#c3d7ff" />
          <path d="M33 69V21h34v48Z" fill="white" stroke="#85a7ed" />
          <path d="m33 21 19-7c1.8-.7 3 .1 3 2v58c0 1.9-1.4 2.8-3 2l-19-7Z" fill="#d7e5ff" />
          <path d="M39 26v29" stroke="#eff6ff" strokeWidth="3" />
          <circle cx="49" cy="46" r="2" fill="#355ec7" stroke="none" />
        </g>
        {failed ? (
          <>
            <circle cx="76" cy="59" r="17.5" fill="#fff" />
            <circle cx="76" cy="59" r="14.4" fill="#ffedcd" stroke="#b56a23" strokeWidth="2" />
            <path d="M76 52.3v8" stroke="#985216" strokeWidth="3.1" />
            <circle cx="76" cy="65" r="1.7" fill="#985216" />
          </>
        ) : (
          <>
            <path d="M62 45h29m-10-10 10 10-10 10" stroke="white" strokeWidth="10" />
            <path d="M62 45h29m-10-10 10 10-10 10" stroke="#2857ce" strokeWidth="4.1" />
          </>
        )}
      </g>
    </svg>
  );
}
