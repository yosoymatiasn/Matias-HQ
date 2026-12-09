import { localDateOffset } from './calendar.ts';
import { uid } from './id.ts';

export interface DailyInput {
  readonly id: string;
  readonly name: string;
  readonly type: 'check' | 'number';
  readonly hidden?: boolean;
  readonly startedOn?: string;
}

export type CheckInHistory = Readonly<
  Record<
    string,
    {
      readonly inputs: Readonly<Record<string, boolean | number>>;
      readonly checkInNotes?: Readonly<Record<string, string>>;
    }
  >
>;
export type CheckInDayState = 'met' | 'other' | 'missing';
export interface CheckInDay {
  readonly date: string;
  readonly label: string;
  readonly weekday: string;
  readonly state: CheckInDayState;
}
export interface CheckInStreak {
  readonly id: string;
  readonly name: string;
  readonly days: number;
  readonly recent: readonly CheckInDay[];
}

const dateLabel = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const weekdayLabel = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' });
export function nextCheckInAnswer(value: boolean | undefined) {
  return value === undefined ? true : value === true ? false : undefined;
}

export const checkInMark = { met: '✓', other: '×', missing: '·' } as const;

export function validCheckInIds(ids: unknown): ids is string[] {
  return (
    Array.isArray(ids) &&
    ids.every((id) => typeof id === 'string' && id.length > 0) &&
    new Set(ids).size === ids.length
  );
}
// A Check-ins card uses a v1 Note as its fallback in releases that predate the feature.
export function isCheckInCard(card?: { type: string; checkInIds?: unknown }) {
  return card?.type === 'notes' && validCheckInIds(card.checkInIds);
}
export function createCheckIn(name: string, startedOn: string) {
  const trimmed = name.trim();
  if (!trimmed || name.length > 250) return undefined;
  return { id: uid(), name: trimmed, type: 'check' as const, unit: '', startedOn };
}
export function activeCheckIns(inputs: readonly DailyInput[]) {
  return inputs.filter(({ type, hidden }) => type === 'check' && !hidden);
}
export function checkInAnswer(history: CheckInHistory | undefined, date: string, id: string) {
  const value = history?.[date]?.inputs[id];
  return typeof value === 'boolean' ? value : undefined;
}
export function checkInNote(history: CheckInHistory | undefined, date: string, id: string) {
  const notes = history?.[date]?.checkInNotes;
  return notes && Object.hasOwn(notes, id) ? notes[id]! : '';
}

export function checkInStreaks(
  inputs: readonly DailyInput[],
  history: CheckInHistory | undefined,
  ids: readonly string[],
  today: string,
): readonly CheckInStreak[] {
  const selected = activeCheckIns(inputs).filter(({ id }) => ids.includes(id));
  if (!selected.length) return [];
  const recent = Array.from({ length: 7 }, (_, index) => localDateOffset(today, index - 6)).map(
    (date) => {
      const calendarDate = new Date(date + 'T12:00:00Z');
      return {
        date,
        label: dateLabel.format(calendarDate),
        weekday: weekdayLabel.format(calendarDate).slice(0, 2),
      };
    },
  );
  const yesterday = localDateOffset(today, -1);
  return selected.map(({ id, name }) => {
    const latest = checkInAnswer(history, today, id) === undefined ? yesterday : today;
    let days = 0;
    for (
      let date = latest;
      checkInAnswer(history, date, id) === true;
      date = localDateOffset(date, -1)
    )
      days += 1;
    return {
      id,
      name,
      days,
      recent: recent.map(({ date, label, weekday }) => {
        const answer = checkInAnswer(history, date, id);
        return {
          date,
          weekday,
          label: label + ': ' + (answer === undefined ? 'Not logged' : answer ? 'Yes' : 'No'),
          state: answer === undefined ? 'missing' : answer ? 'met' : 'other',
        };
      }),
    };
  });
}
