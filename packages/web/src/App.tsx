import { usePageAnalytics } from './usePageAnalytics.js';
import { pageForPath } from '../../../analytics/schema.js';
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthorizePage } from './pages/AuthorizePage';
import { LoginPage } from './pages/LoginPage';
import { SignupPage } from './pages/SignupPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { VerifyEmailPage } from './pages/VerifyEmailPage';
import { AccountPage } from './pages/AccountPage';
import { LogoutPage } from './pages/LogoutPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { TermsPage } from './pages/TermsPage';

export function App(): ReactNode {
  const { pathname, hash } = useLocation();
  const previousPath = useRef(pathname);
  usePageAnalytics(pageForPath(pathname), pathname);
  useLayoutEffect(() => {
    // Native Back restoration can otherwise overwrite the router's new heading position.
    const restoration = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    return () => {
      window.history.scrollRestoration = restoration;
    };
  }, []);
  useLayoutEffect(() => {
    const changedPath = previousPath.current !== pathname;
    previousPath.current = pathname;
    const anchor = hash ? document.getElementById(hash.slice(1)) : null;
    if (anchor) {
      anchor.scrollIntoView({ block: 'start', behavior: 'instant' });
      return;
    }
    if (!changedPath) return;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    // Keep a form's autofocus; document routes need their new heading announced instead.
    if (!document.activeElement?.matches('main input, main textarea, main select')) {
      document.querySelector<HTMLHeadingElement>('main h1')?.focus({ preventScroll: true });
    }
  }, [pathname, hash]);
  useEffect(() => {
    const titles: Record<string, string> = {
      '/authorize': 'Confirm sign-in',
      '/login': 'Sign in',
      '/signup': 'Create account',
      '/forgot-password': 'Reset password',
      '/reset-password': 'Choose a new password',
      '/verify-email': 'Verify email',
      '/account': 'Your account',
      '/logout': 'Sign out',
      '/privacy': 'Privacy',
      '/terms': 'Terms',
    };
    document.title = `${titles[pathname] ?? 'Your account'} · aidenjang accounts`;
  }, [pathname]);
  return (
    <Routes>
      <Route path="/authorize" element={<AuthorizePage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/account" element={<AccountPage />} />
      <Route path="/logout" element={<LogoutPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/terms" element={<TermsPage />} />
      <Route path="*" element={<Navigate to="/account" replace />} />
    </Routes>
  );
}
