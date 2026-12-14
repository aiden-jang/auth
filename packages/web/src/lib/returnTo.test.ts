import { afterEach, expect, it, vi } from 'vitest';
import { APPS } from './apps';
import { returnAppFor, safeReturnTo } from './returnTo';

afterEach(() => vi.unstubAllGlobals());

it.each([
  'ftp://localhost:34110/account',
  'ws://127.0.0.1:34110/account',
  'javascript://localhost/%0aalert(1)',
  'https://guest:secret@worth.aidenjang.com/',
])('rejects a non-web or credential-bearing redirect even in development: %s', (target) => {
  vi.stubGlobal('window', {
    location: { origin: 'http://localhost:34110', hostname: 'localhost' },
  });
  expect(safeReturnTo(target)).toBeNull();
});

it('preserves ordinary web handoffs from a local sign-in', () => {
  vi.stubGlobal('window', {
    location: { origin: 'http://localhost:34110', hostname: 'localhost' },
  });
  expect(safeReturnTo('http://127.0.0.1:34300/lists')).toBe('http://127.0.0.1:34300/lists');
  expect(safeReturnTo('https://worth.aidenjang.com/lists')).toBe(
    'https://worth.aidenjang.com/lists',
  );
});

it.each(APPS)('shows only the $name host for a recognized destination', (app) => {
  vi.stubGlobal('window', {
    location: { origin: 'http://localhost:34110', hostname: 'localhost' },
  });
  for (const base of [app.url, app.devUrl]) {
    const destination = returnAppFor(base + '/private?name=other#section');
    expect(destination?.name).toBe(app.name);
    expect(destination?.host).toBe(new URL(base).host);
  }
});

it('keeps unrecognized destinations unbranded even on the shared domain', () => {
  vi.stubGlobal('window', {
    location: { origin: 'https://accounts.aidenjang.com', hostname: 'accounts.aidenjang.com' },
  });
  expect(returnAppFor('https://unknown.aidenjang.com/?name=worth')).toBeNull();
  expect(returnAppFor('http://localhost:34300')).toBeNull();
});
