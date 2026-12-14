import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import type { AccountSection } from '../lib/useAccountNavigation';
import { LauncherArt } from './LauncherArt';
import { AccountDetailsArt } from './AccountDetailsArt';
import { MadeBy, Wordmark } from './AccountBrand';

export function AccountShell({
  title,
  subtitle,
  section,
  action,
  navigation,
  identity,
  legal = false,
  children,
}: {
  title: string;
  subtitle?: string;
  section?: AccountSection | undefined;
  action?: ReactNode;
  navigation: ReactNode;
  identity?: ReactNode;
  legal?: boolean;
  children: ReactNode;
}): ReactNode {
  const details = section === 'profile' || section === 'data';
  const panelClass =
    section === 'apps'
      ? 'hub-panel app-catalog'
      : details
        ? 'hub-panel details-panel'
        : 'hub-panel';
  const layout = legal ? 'legal-content' : 'hub-workspace';
  const Panel = legal ? 'article' : 'div';
  const links = (
    <nav className="hub-pages" aria-label="Main navigation">
      <NavLink to="/account">Account</NavLink>
      <NavLink to="/privacy">Privacy</NavLink>
      <NavLink to="/terms">Terms</NavLink>
    </nav>
  );
  return (
    <main className="hub-shell">
      <a href="#account-content" className="auth-skip-link">
        Skip to main content
      </a>
      <header className="hub-masthead">
        <Wordmark />
        {legal ? links : action}
      </header>
      <div className={`hub-width ${layout}`}>
        {navigation && (
          <aside className="hub-sidebar">
            {identity}
            {navigation}
          </aside>
        )}
        <Panel
          id="account-content"
          tabIndex={-1}
          data-focus-fallback=""
          className={legal ? 'legal-document' : panelClass}
          aria-labelledby={legal ? 'account-page-heading' : undefined}
        >
          <div className="hub-intro">
            <h1 id="account-page-heading" tabIndex={-1}>
              {title}
            </h1>
            {subtitle && <p>{subtitle}</p>}
            {section === 'apps' && <LauncherArt />}
            {details && <AccountDetailsArt section={section} />}
          </div>
          {children}
        </Panel>
      </div>
      <footer className="hub-footer hub-width">
        <MadeBy />
        {!legal && links}
      </footer>
    </main>
  );
}
