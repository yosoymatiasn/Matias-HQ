export const displayNameLimit = 60;

export function normalizeDisplayName(value: unknown): string {
  const name = typeof value === 'string' ? value.replace(/\r\n?|\n/g, ' ').trim() : '';
  return name.length <= displayNameLimit ? name : '';
}

export function sidebarHomeLabel(value: unknown): string {
  const name = normalizeDisplayName(value);
  return name ? name + ' HQ' : 'Personal HQ';
}

export interface DashboardGreeting {
  readonly lead: string;
  readonly name: string;
  readonly emphasizeName: boolean;
}
export function dashboardGreetingView(now: Date, displayName?: string): DashboardGreeting {
  const hour = now.getHours();
  const name = normalizeDisplayName(displayName);
  const greeting =
    hour < 5
      ? 'Go to sleep'
      : hour < 12
        ? 'Good morning'
        : hour < 18
          ? 'Good afternoon'
          : 'Good evening';
  return Object.freeze({
    lead: greeting + (name ? ', ' : '.'),
    name: name ? name + '.' : '',
    emphasizeName: hour < 5 && Boolean(name),
  });
}
