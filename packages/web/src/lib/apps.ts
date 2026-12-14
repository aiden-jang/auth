export const APPS = [
  {
    name: 'worth',
    tagline: 'What you’ve tried',
    url: 'https://worth.aidenjang.com',
    devUrl: 'http://localhost:34300',
    accent: '#66744a',
    paper: '#f5f6ef',
    border: '#e0e4d5',
    stroke: '#879470',
    fill: '#dce4c8',
  },
  {
    name: 'owewell',
    tagline: 'Split expenses',
    url: 'https://owewell.aidenjang.com',
    devUrl: 'http://localhost:30001',
    accent: '#2c7e6e',
    paper: '#eff8f6',
    border: '#d7eae6',
    stroke: '#529788',
    fill: '#bce3d6',
  },
  {
    name: 'bloomnote',
    tagline: 'Send a flower note',
    url: 'https://bloomnote.aidenjang.com',
    devUrl: 'http://localhost:32100',
    accent: '#ad526e',
    paper: '#fff3f6',
    border: '#f2dce3',
    stroke: '#bc6885',
    fill: '#f3c1d0',
  },
  {
    name: 'wherever',
    tagline: 'Pick a restaurant',
    url: 'https://wherever.aidenjang.com',
    devUrl: 'http://localhost:5173',
    accent: '#ab5a2c',
    paper: '#fff5ef',
    border: '#f4dfd1',
    stroke: '#c47950',
    fill: '#ffdac0',
  },
  {
    name: 'mrrp',
    tagline: 'A room for two',
    url: 'https://mrrp.aidenjang.com',
    devUrl: 'http://localhost:30005',
    accent: '#5a7d46',
    paper: '#f3f7ee',
    border: '#dfe8d8',
    stroke: '#789165',
    fill: '#dae8c9',
  },
  {
    name: 'iguess',
    tagline: 'Draw and guess',
    url: 'https://iguess.aidenjang.com',
    devUrl: 'http://localhost:33100',
    accent: '#515fb7',
    paper: '#f1f3ff',
    border: '#dcdef9',
    stroke: '#7481ce',
    fill: '#c9d0ff',
  },
  {
    name: 'meanwhile.',
    tagline: 'Live Earth events',
    url: 'https://meanwhile.aidenjang.com',
    devUrl: 'http://localhost:31600',
    accent: '#436e9e',
    paper: '#eff5fc',
    border: '#d9e5f5',
    stroke: '#618bbf',
    fill: '#c1d7f5',
  },
] as const;

export type AppLink = (typeof APPS)[number];

/** True when the account UI is being served from a local dev origin. */
function isLocalHost(): boolean {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname;
  return h === 'localhost' || h === '127.0.0.1';
}

/** Locally, link to the app's dev server so clicking through does not jump to production. */
export function appHref(app: AppLink): string {
  return isLocalHost() ? app.devUrl : app.url;
}
