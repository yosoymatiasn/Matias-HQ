export interface HistoryLogSnapshot {
  readonly note: string;
  readonly editingNote: boolean;
  readonly checkInSetup: boolean;
  readonly noteURL: string;
  readonly inputsVersion: number;
  readonly inputs: readonly Readonly<{
    id: string;
    name: string;
    unit: string;
    type: 'number' | 'check';
    hidden?: boolean;
    value?: number | boolean;
  }>[];
}
export type HistoryLogAction =
  | { kind: 'note'; value: string }
  | { kind: 'number'; id: string; value: number | undefined }
  | { kind: 'choice'; id: string; value: boolean | undefined }
  | { kind: 'visibility'; id: string; visible: boolean }
  | { kind: 'mode'; editing: boolean }
  | { kind: 'add'; name: string; type: 'number' | 'check'; unit: string };
