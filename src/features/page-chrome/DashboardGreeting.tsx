import { useLayoutEffect, useRef } from 'react';
import { usePageRefreshState } from '../../state/page-refresh';
import type { PageChromeServices } from './services';

export function DashboardGreeting({
  bridge,
  initial,
}: {
  bridge: PageChromeServices;
  initial: string;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [greeting, setGreeting] = usePageRefreshState(initial);
  useLayoutEffect(
    () => bridge.attachDashboardGreeting(heading.current!, setGreeting),
    [bridge, setGreeting],
  );
  return (
    <h1 className="dashboard-title" data-dashboard-greeting="" ref={heading}>
      {greeting}
    </h1>
  );
}
