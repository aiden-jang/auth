import { destinationName } from '../../shared/destinations.js';
export function returnAppName(raw: string | null | undefined): string | null {
  if (!raw || !URL.canParse(raw)) return null;
  return destinationName(new URL(raw));
}
