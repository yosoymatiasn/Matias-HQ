export interface HistoryTarget {
  readonly date: string;
  readonly restoreId?: string;
}
export type HistoryStatus = 'pending' | 'done' | 'short';
export type HistoryViewAction =
  | { historyDay: string }
  | { historyWeek: '-1' | '1' }
  | { historyToday: '' }
  | { historyTask: string; historyPlanDate?: string }
  | { historyCarry: string; historyPlanDate: string }
  | HistoryFocusAction;
export type HistoryFocusAction =
  | { kind: 'intention'; value: string }
  | { kind: 'addPriority'; key: string }
  | { kind: 'removePriority'; id: string }
  | { kind: 'movePriority'; id: string; offset: -1 | 1 };
export interface HistoryViewSnapshot extends HistoryTarget {
  readonly log: import('./history-log').HistoryLogSnapshot;
  readonly today: string;
  readonly logged: boolean;
  readonly dateLabel: string;
  readonly relative: string;
  readonly intention: string;
  readonly calendar: Readonly<{
    weekRange: string;
    previousDisabled: boolean;
    nextDisabled: boolean;
    days: readonly Readonly<{
      date: string;
      logged: boolean;
      weekday: string;
      number: number;
      label: string;
    }>[];
  }>;
  readonly activity: readonly Readonly<{
    title: string;
    count: number;
    groups: readonly Readonly<{ source: string; texts: readonly string[] }>[];
  }>[];
  readonly priorities: readonly Readonly<{
    id: string;
    linked: boolean;
    status: HistoryStatus;
    text: string;
  }>[];
  readonly planning: Readonly<{
    intention: string;
    choices: readonly Readonly<{ key: string; text: string; area: string }>[];
  }> | null;
  readonly legacyFocus: Readonly<{ text: string; status: HistoryStatus }> | null;
  readonly review:
    | readonly Readonly<{
        date: string;
        id: string;
        text: string;
        linked: boolean;
        active: boolean;
        available: boolean;
        sourceLabel: string;
      }>[]
    | null;
}
export interface HistoryViewRenderer {
  mount(data: HistoryViewSnapshot, reviewOpen?: boolean): void;
  update(data: HistoryViewSnapshot): void;
  unmount(): void;
}

export interface HistoryProps {
  bridge: import('./contracts').HqBridge;
  data: HistoryViewSnapshot;
}
