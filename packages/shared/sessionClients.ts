// Service-bound clients are independent of the app launcher and general return links.
export const sessionClients = {
  worth: 'https://worth.aidenjang.com',
  bloomnote: 'https://bloomnote.aidenjang.com',
  mrrp: 'https://mrrp.aidenjang.com',
  owewell: 'https://owewell.aidenjang.com',
} as const;
export type SessionClient = keyof typeof sessionClients;
export function sessionClient(id: string): string | null {
  return Object.hasOwn(sessionClients, id) ? sessionClients[id as SessionClient] : null;
}
