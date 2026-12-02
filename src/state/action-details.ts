import type { ActionSource } from '../domain/actions';

export interface ActionSchedule {
  readonly repeat: 'once' | 'daily' | 'weekly' | 'monthly';
  readonly days?: readonly number[];
  readonly week?: number;
  readonly monthDay?: number | 'last';
  readonly since?: string;
  readonly until?: string;
}
export interface ActionDetailsDraft {
  readonly text: string;
  readonly notes: string;
  readonly schedule: ActionSchedule;
  readonly dueDate: string;
  readonly music: string;
  readonly albumFinished?: boolean;
  readonly links: readonly Readonly<{ name: string; url: string }>[];
  readonly readingRotation?: string;
  readonly destinationId: string;
}
export interface ActionDetailsOpening {
  readonly source: ActionSource;
  readonly title: string;
  readonly noun: 'Task' | 'Step' | 'Reminder';
  readonly initial: ActionDetailsDraft;
  readonly scheduleSummary: string;
  readonly musicSummary: string;
  readonly originalSpotify?: string;
  readonly destinations: readonly Readonly<{ value: string; label: string }>[];
  readonly rotations: readonly Readonly<{
    name: string;
    rotations: readonly Readonly<{
      value: string;
      areaId: string;
      cardId: string;
      title: string;
    }>[];
  }>[];
}
export type ActionDetailsResult =
  | Readonly<{ ok: true }>
  | Readonly<{
      ok: false;
      field: 'source' | 'text' | 'schedule' | 'links' | 'music' | 'rotation' | 'destination';
      linkIndex?: number;
    }>;
export interface ActionDetailsSession {
  readonly opening: ActionDetailsOpening;
  commit(draft: ActionDetailsDraft): ActionDetailsResult;
  remove(keyboard: boolean): void;
  close(): void;
  invalidate(): void;
}
export interface ActionDetailsHosts {
  fields: HTMLElement;
  secondary: HTMLElement;
}
export interface ActionDetailsRenderer {
  mount(hosts: ActionDetailsHosts, session: ActionDetailsSession): () => boolean;
  unmount(): void;
}
