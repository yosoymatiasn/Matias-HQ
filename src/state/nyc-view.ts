import type { LinkSnapshot } from '../domain/cards';
import type { NycUpcomingRow } from './upcoming-view';
export interface NycViewTarget {
  readonly kind: 'filters' | 'category' | 'archive' | 'upcoming';
  readonly categoryId?: string;
  readonly filtered: boolean;
  readonly now: string;
  readonly restoreId?: string;
}
export interface NycLink extends LinkSnapshot {
  readonly note: string;
  readonly detail: string;
  readonly starred: boolean;
}
export type NycViewSnapshot =
  | Readonly<{
      kind: 'filters';
      count: number;
      filters: readonly Readonly<{ id: string; label: string; pressed: boolean }>[];
    }>
  | Readonly<{
      kind: 'category';
      id: string;
      name: string;
      editable: boolean;
      collapsed: boolean;
      filtered: boolean;
      grid: boolean;
      image?: string;
      icon: string;
      entries: readonly NycLink[];
    }>
  | Readonly<{ kind: 'archive'; entries: readonly NycLink[] }>
  | Readonly<{ kind: 'upcoming'; range: string; rows: readonly NycUpcomingRow[] }>;
export type NycViewAction =
  | 'filter'
  | 'clear-filters'
  | 'range'
  | 'collapse'
  | 'settings'
  | 'add'
  | 'star'
  | 'edit'
  | 'restore';

/** Whole-page layout projection; entries and commands stay in the existing shared views. */
export interface NycPageView {
  readonly target: import('./page-view').PageTarget;
  readonly filters: NycViewTarget;
  readonly upcoming: NycViewTarget;
  readonly archive: NycViewTarget;
  readonly categories: readonly NycViewTarget[];
  readonly empty: boolean;
  readonly spacing: string;
}
