export interface HistoryLogSnapshot {
  readonly note: string;
  readonly editingNote: boolean;
  readonly showUnlogged: boolean;
  readonly noteURL: string;
  readonly inputsVersion: number;
  readonly inputs: readonly Readonly<{
    id: string;
    name: string;
    unit: string;
    type: 'number' | 'check';
    hidden?: boolean;
    legacy: boolean;
    value?: number | boolean;
    note: string;
  }>[];
}
export type CheckInResponseAction =
  | { kind: 'choice'; id: string; value: boolean | undefined }
  | { kind: 'checkInNote'; id: string; value: string };

export type CheckInCardAction =
  Extract<CheckInResponseAction, { kind: 'checkInNote' }> | { kind: 'cycle'; id: string };

export type HistoryLogAction =
  | CheckInResponseAction
  | { kind: 'note'; value: string }
  | { kind: 'number'; id: string; value: number | undefined }
  | { kind: 'visibility'; id: string; visible: boolean }
  | { kind: 'mode'; editing: boolean };
