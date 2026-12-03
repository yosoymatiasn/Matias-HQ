export interface DashboardGreeting {
  readonly lead: string;
  readonly emphasizeName: boolean;
}
export function dashboardGreetingView(now: Date): DashboardGreeting {
  const hour = now.getHours();
  return Object.freeze({
    lead:
      hour < 5
        ? 'Go to sleep, '
        : `${hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'}, `,
    emphasizeName: hour < 5,
  });
}
