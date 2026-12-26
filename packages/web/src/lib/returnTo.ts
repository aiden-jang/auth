import { approvedDestination } from '../../../shared/destinations';
import { APPS, type AppLink } from './apps';

export type ReturnApp = AppLink & { host: string };

export function safeReturnTo(raw: string | null): string | null {
  return approvedDestination(raw, window.location.origin);
}

/** The verified app a sign-in will return to, including its visual accent for the handoff cue. */
export function returnAppFor(raw: string | null): ReturnApp | null {
  const target = safeReturnTo(raw);
  if (!target) return null;
  try {
    const url = new URL(target);
    const app = APPS.find((candidate) => {
      const production = new URL(candidate.url);
      const local = new URL(candidate.devUrl);
      return url.hostname === production.hostname || url.origin === local.origin;
    });
    return app ? { ...app, host: url.host } : null;
  } catch {
    return null;
  }
}
