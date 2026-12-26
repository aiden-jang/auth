const applications = new Map([
  ['worth', 34300],
  ['owewell', 30001],
  ['bloomnote', 32100],
  ['wherever', 5173],
  ['mrrp', 30005],
  ['iguess', 33100],
  ['meanwhile', 31600],
]);
const local = (host: string) => host === 'localhost' || host === '127.0.0.1';
const origins = new Map(
  [...applications.keys()].map((name) => ['https://' + name + '.aidenjang.com', name]),
);

export function destinationName(url: URL): string | null {
  if (url.username || url.password || url.protocol !== 'https:') return null;
  return origins.get(url.origin) ?? null;
}

export function approvedDestination(raw: string | null, base: string): string | null {
  if (!raw) return null;
  try {
    const here = new URL(base);
    const url = new URL(raw, here.origin);
    if (url.username || url.password || !['https:', 'http:'].includes(url.protocol)) return null;
    if (
      url.origin === here.origin ||
      destinationName(url) ||
      [
        'https://aidenjang.com',
        'https://www.aidenjang.com',
        'https://accounts.aidenjang.com',
      ].includes(url.origin)
    )
      return url.href;
    if (
      local(here.hostname) &&
      local(url.hostname) &&
      url.protocol === 'http:' &&
      [...applications.values(), 34110].includes(Number(url.port))
    )
      return url.href;
  } catch {
    return null;
  }
  return null;
}
