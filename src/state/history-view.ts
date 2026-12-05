export interface HistoryTarget {
  readonly date: string;
  readonly restoreId?: string;
}
export type HistoryStatus = 'pending' | 'done' | 'short';
export type HistoryMode = 'day' | 'week' | 'check-in';
export type HistoryHighlight = Readonly<{
  id: string;
  text: string;
  source?: Readonly<{ id: string; kind: 'task' | 'routine'; label: string }>;
}>;
export type HistoryViewAction =
  | { historyDay: string }
  | { historyOpenDay: string; checkInId?: string }
  | { historyMode: 'day' | 'week' | 'back' }
  | { historyCheckIn: string }
  | { historySaveHighlight: string; highlightId?: string }
  | { historyHighlightCompletion: string; completionKind: 'task' | 'routine' }
  | { historyRemoveHighlight: string }
  | { historyWeek: '-1' | '1' }
  | { historyToday: '' }
  | { historyTask: string; historyPlanDate?: string }
  | { historyCarry: string; historyPlanDate: string }
  | { historyRemoveCompletion: string }
  | HistoryFocusAction;
export type HistoryFocusAction =
  | { kind: 'intention'; value: string }
  | { kind: 'addPriority'; key: string }
  | { kind: 'removePriority'; id: string }
  | { kind: 'movePriority'; id: string; offset: -1 | 1 };
export interface HistoryCompletion {
  readonly id: string;
  readonly text: string;
  readonly removable: boolean;
}
export interface HistoryActivity {
  readonly count: number;
  readonly boards: readonly Readonly<{
    key: string;
    title: string;
    count: number;
    collapsed: boolean;
    open: boolean;
    unassigned: readonly HistoryCompletion[];
    cards: readonly Readonly<{
      key: string;
      title: string;
      items: readonly HistoryCompletion[];
      collapsed: boolean;
      open: boolean;
    }>[];
  }>[];
}

export interface HistoryViewSnapshot extends HistoryTarget {
  readonly mode: HistoryMode;
  readonly checkInReturn: 'day' | 'week';
  readonly openCheckIn: string | null;
  readonly completedOpen: boolean;
  readonly openChecks: readonly string[];
  readonly highlights: readonly HistoryHighlight[];
  readonly week: Readonly<{
    checks: readonly Readonly<{
      id: string;
      name: string;
      answers: readonly (boolean | undefined)[];
    }>[];
    highlights: readonly Readonly<{ date: string; label: string; highlight: HistoryHighlight }>[];
  }> | null;
  readonly checkInHistory: Readonly<{
    id: string;
    name: string;
    entries: readonly Readonly<{ date: string; label: string; answer?: boolean; note: string }>[];
  }> | null;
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
  readonly activity: HistoryActivity | null;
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
