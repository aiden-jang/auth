import type { ReactNode } from 'react';

const paths = {
  copy: 'M9 9h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2ZM16 6V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 1 1.7',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Zm0 0v6h6m-10 4-2 2.5 2 2.5m4-5 2 2.5-2 2.5',
  trash:
    'M4 6h16M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 6l.85 13a2 2 0 0 0 2 2h6.3a2 2 0 0 0 2-2L18 6M10 10v7m4-7v7',
  tick: 'M5 12l4 4 10-10',
  send: 'M22 2 8.5 15.5M22 2l-8 20-5.5-6.5L2 10l20-8Z',
  spin: 'M21 12a9 9 0 1 1-9-9',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M5.5 10h13a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19.5v-8A1.5 1.5 0 0 1 5.5 10ZM12 14v3',
  passkey:
    'M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 20a7 7 0 0 1 10-6.32M21.5 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm-3 3v6m0-2.7H21',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v6m0-10v.01',
  error: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 7v6m0 4v.01',
  sync: 'M7.5 18H7a5 5 0 1 1 .28-10 7 7 0 0 1 13 3 4 4 0 0 1-1 7H18m-9-3.5 3 3 5-5.5',
  hourglass: 'M7 2h10M7 22h10M8 2v4c0 3 3 4 4 6 1-2 4-3 4-6V2M8 22v-4c0-3 3-4 4-6 1 2 4 3 4 6v4',
  credential: 'M15 15a6.5 6.5 0 1 0-6-6l-7 7v6h5v-3h3v-2h2l2.2-2.2ZM17.4 6.7v.6',
  mail: 'M3 6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Zm0 0 9 7 9-7',
  clock: 'M12 7v5l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
  forward: 'M5 12h14m-6-6 6 6-6 6',
  back: 'M19 12H5m6-6-6 6 6 6',
  apps: 'M4 3h6v6H4zM14 3h6v6h-6zM4 13h6v6H4zM14 13h6v6h-6z',
  profile: 'M15.5 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM5 20v-2a7 7 0 0 1 14 0v2',
  signin: 'M14 8a5 5 0 1 1-10 0 5 5 0 1 1 10 0Zm-1.5 3.5 8 8m-3-3 3-3m-6 0 3-3',
  devices: 'M5 3h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm3 18h8m-4-5v5',
  data: 'M4 7h16v13H4zM3 3h18v4H3zM9 11h6',
  close: 'M6 6l12 12M6 18 18 6',
  key: 'M21 2l-9.4 9.4m0 0a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8ZM16 7l3 3M18 5l3 3',
  arrow: 'M7 17 17 7M7 7h10v10',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  refresh: 'M3 11a9 9 0 1 1 2 7M3 4v7h7',
  edit: 'm14.5 5.5 4 4M4 20l4.5-1 12-12a2.85 2.85 0 0 0-4-4l-12 12z',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
  monitor: 'M4 3h16a2 2 0 0 1 2 2v12H2V5a2 2 0 0 1 2-2ZM8 21h8M12 17v4',
  phone: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM11 18h2',
  chevron: 'm6 9 6 6 6-6',
  check: 'm9 12 2 2 4-4M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
  plus: 'M12 5v14M5 12h14',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
};

export function AccountIcon({ kind }: { kind: keyof typeof paths }): ReactNode {
  return (
    <svg
      className="account-icon"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[kind]} />
    </svg>
  );
}
