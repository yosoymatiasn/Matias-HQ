import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { localDateOffset } from '../src/domain/calendar.ts';
import {
  validCalendarDate,
  validRecurrence,
  validActionSchedule,
  recurrenceOccurs,
  recurrenceLabel,
  actionRepeat,
  actionOccurs,
} from '../src/domain/recurrence.ts';

test('calendar validation and offsets preserve leap years, month/year rollover and reject malformed dates', () => {
  for (const value of ['2024-02-29', '2026-12-31', '0000-01-01'])
    assert.equal(validCalendarDate(value), true);
  for (const value of ['2026-02-29', '2026-04-31', '2026-13-01', '2026-1-01', '', null, 20260101])
    assert.equal(validCalendarDate(value), false);
  assert.equal(localDateOffset('2024-02-28', 1), '2024-02-29');
  assert.equal(localDateOffset('2024-03-01', -1), '2024-02-29');
  assert.equal(localDateOffset('2026-12-31', 1), '2027-01-01');
});
test('HQ day follows local time while calendar offsets remain stable across DST boundaries', () => {
  const moduleUrl = new URL('../src/domain/calendar.ts', import.meta.url).href;
  for (const [zone, expected] of [
    ['America/New_York', '2026-03-07'],
    ['UTC', '2026-03-08'],
    ['Asia/Tokyo', '2026-03-08'],
  ]) {
    const code = `import {day,localDateOffset} from ${JSON.stringify(moduleUrl)}; console.log(JSON.stringify([day(new Date('2026-03-08T04:30:00Z')),localDateOffset('2026-03-08',1),localDateOffset('2026-11-01',-1)]));`;
    const result = JSON.parse(
      execFileSync(process.execPath, ['--input-type=module', '-e', code], {
        env: { ...process.env, TZ: zone },
        encoding: 'utf8',
      }),
    );
    assert.deepEqual(result, [expected, '2026-03-09', '2026-10-31'], zone);
  }
});
test('generic recurrence and action validation retain their distinct legacy acceptance rules', () => {
  assert.equal(validRecurrence({ repeat: 'weekly', days: [1, 1], week: 'unused' }), true);
  assert.equal(validActionSchedule({ repeat: 'weekly', days: [1, 1] }), false);
  assert.equal(validActionSchedule({ repeat: 'weekly', days: [1], week: 2 }), false);
  assert.equal(validActionSchedule(undefined), true);
  assert.equal(validActionSchedule({ repeat: 'once' }), true);
  assert.equal(validActionSchedule({ repeat: 'once', since: '2026-01-01' }), false);
  for (const value of [
    null,
    {},
    { repeat: 'daily', days: [] },
    { repeat: 'weekly', days: [] },
    { repeat: 'monthly', monthDay: 32 },
    { repeat: 'daily', since: '2026-12-03', until: '2026-12-02' },
  ])
    assert.equal(validRecurrence(value), false);
});
test('monthly numbered days and fifth weekdays skip missing occurrences while last-day repeats follow leap years', () => {
  assert.equal(recurrenceOccurs({ repeat: 'monthly', monthDay: 31 }, '2026-04-30'), false);
  assert.equal(recurrenceOccurs({ repeat: 'monthly', monthDay: 31 }, '2026-05-31'), true);
  assert.equal(recurrenceOccurs({ repeat: 'monthly', monthDay: 'last' }, '2024-02-28'), false);
  assert.equal(recurrenceOccurs({ repeat: 'monthly', monthDay: 'last' }, '2024-02-29'), true);
  assert.equal(recurrenceOccurs({ repeat: 'monthly', days: [0], week: 5 }, '2026-03-29'), true);
  assert.equal(recurrenceOccurs({ repeat: 'monthly', days: [0], week: 5 }, '2026-04-26'), false);
});
test('date ranges remain inclusive, labels retain weekday order and implicit routine/action defaults remain distinct', () => {
  const schedule = {
    repeat: 'weekly',
    days: [0, 1],
    since: '2026-03-01',
    until: '2026-03-02',
  } as const;
  assert.equal(recurrenceOccurs(schedule, '2026-03-01'), true);
  assert.equal(recurrenceOccurs(schedule, '2026-03-02'), true);
  assert.equal(recurrenceOccurs(schedule, '2026-03-08'), false);
  assert.equal(recurrenceLabel(schedule), 'Mon, Sun');
  assert.equal(
    recurrenceLabel({ repeat: 'monthly', days: [0], week: 2 }),
    'Second Sun of the month',
  );
  assert.equal(actionRepeat({}, 'routine'), 'daily');
  assert.equal(actionRepeat({}, 'area-task'), 'once');
  assert.equal(actionOccurs({}, 'routine', '2026-12-02'), true);
  assert.equal(actionOccurs({}, 'area-task', '2026-12-02'), true);
});
