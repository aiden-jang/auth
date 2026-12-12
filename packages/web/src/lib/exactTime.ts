export function exactTime(iso: string): string {
  const date = new Date(iso);
  return [
    date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
    date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
  ].join(' · ');
}
