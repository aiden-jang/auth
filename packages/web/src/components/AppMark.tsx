import type { ReactNode } from 'react';
import type { AppLink } from '../lib/apps';

export function AppMark({ name }: { name: AppLink['name'] }): ReactNode {
  const icon = name === 'meanwhile.' ? 'everythingisfine' : name;
  return <img className="app-mark" src={`/apps/${icon}.svg`} alt="" width="46" height="46" />;
}
