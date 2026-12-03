import type { UpcomingSettings, UpcomingSources, UpcomingDescription } from './card-settings';
/** Shared controls accept only filter presentation and commands, not the full card editor. */
export interface UpcomingControls {
  readonly initial: { readonly upcoming: UpcomingSettings | null };
  changeUpcoming(sources: UpcomingSources, days: number): boolean;
  describeUpcoming(sources: UpcomingSources, days: number): UpcomingDescription;
}
export interface UpcomingFilterSession extends UpcomingControls {
  close(): void;
  invalidate(): void;
}
export interface UpcomingFilterRenderer {
  mount(host: HTMLElement, session: UpcomingFilterSession): void;
  unmount(): void;
}
