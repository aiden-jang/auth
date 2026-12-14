import type { ReactNode } from 'react';
import { APPS, appHref } from '../lib/apps';
import { appStyle } from '../lib/theme';
import { AppArt } from './AppArt';
import { AppMark } from './AppMark';

export function AppLauncher(): ReactNode {
  return (
    <section id="account-apps" className="hub-section" aria-label="Apps">
      <ul className="hub-app-grid">
        {APPS.map((app) => (
          <li key={app.name}>
            <a
              href={appHref(app)}
              className="hub-app-link"
              data-app={app.name}
              style={appStyle(app)}
            >
              <AppMark name={app.name} />
              <span className="launch-info">
                <span translate="no" className="hub-app-name">
                  {app.name}
                  <svg
                    className="tile-go"
                    aria-hidden="true"
                    width="14"
                    height="14"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.85"
                  >
                    <path d="m5 15 10-10M5 5h10v10" />
                  </svg>
                </span>
                <span className="hub-app-tagline">{app.tagline}</span>
              </span>
              <AppArt name={app.name} />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
