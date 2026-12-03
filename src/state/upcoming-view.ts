import type { CardSource } from '../domain/cards';
import type { ActionRowTarget } from './action-row';
export interface UpcomingViewTarget extends CardSource {
  readonly now: string;
  readonly viewKey: string;
  readonly hideFocused: boolean;
  readonly currentDailyOnly: boolean;
  readonly fixed: boolean;
  readonly restoreId?: string;
}
export type UpcomingDisclosureState = Partial<Record<'tasks' | 'routines' | 'nyc', boolean>>;
export interface NycUpcomingRow {
  readonly when: string;
  readonly name: string;
  readonly subtitle: string;
  readonly href: string;
  readonly ends?: string;
  readonly calendar?: string;
  readonly calendarLabel: string;
  readonly calendarName: string;
}
export type UpcomingSection =
  | Readonly<{ kind: 'tasks' | 'routines'; label: string; rows: readonly ActionRowTarget[] }>
  | Readonly<{ kind: 'nyc'; label: string; rows: readonly NycUpcomingRow[] }>
  | Readonly<{
      kind: 'birthdays';
      rows: readonly Readonly<{
        id: string;
        name: string;
        href: string;
        date: string;
        label: string;
      }>[];
    }>;
export interface UpcomingViewSnapshot {
  readonly days: number;
  readonly sections: readonly UpcomingSection[];
}
