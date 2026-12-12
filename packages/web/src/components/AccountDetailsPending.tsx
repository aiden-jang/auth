import type { ReactNode } from 'react';
import { Skeleton } from './Skeleton';

export function AccountDetailsPending({ section }: { section: 'profile' | 'data' }): ReactNode {
  if (section === 'profile') {
    return (
      <div className="details-loading">
        {['name', 'email'].map((field) => (
          <div key={field} className="line detail">
            <Skeleton className="mark" />
            <div>
              <div className="key">
                <Skeleton className={field === 'name' ? 'h-2.5 w-[86px]' : 'h-2.5 w-[47px]'} />
                {field === 'email' && <Skeleton className="h-5 w-[68px]" />}
              </div>
              <div className="value">
                <Skeleton
                  className={field === 'name' ? 'h-[15px] w-[115px]' : 'h-[15px] w-[153px]'}
                />
              </div>
            </div>
            <Skeleton className="row-action h-11" />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="details-loading">
      <div className="line export-area">
        <Skeleton className="mark" />
        <div className="export-title">
          <Skeleton className="h-[15px] w-[131px]" />
          <Skeleton className="h-2.5 w-[86px]" />
        </div>
        <div className="export-contents">
          <ul className="included">
            {['w-[76px]', 'w-[126px]', 'w-[114px]', 'w-[105px]', 'w-[127px]'].map((width) => (
              <li key={width}>
                <Skeleton className={`h-[11px] ${width}`} />
              </li>
            ))}
          </ul>
          <div className="excluded">
            <Skeleton className="h-[11px] w-[301px]" />
          </div>
        </div>
        <Skeleton className="h-11" />
      </div>
      <div className="danger">
        <div className="danger-title">
          <Skeleton className="mark" />
          <Skeleton className="h-3.5 w-[123px]" />
        </div>
        <div className="danger-copy">
          <Skeleton className="h-[11px] w-[426px]" />
          <Skeleton className="h-[11px] w-[62%]" />
        </div>
        <Skeleton className="h-11 w-[157px]" />
      </div>
    </div>
  );
}
