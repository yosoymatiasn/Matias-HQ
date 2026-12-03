import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkInSelection, checkInStreaks, isCheckInCard } from '../src/domain/check-ins.ts';
import type { DailyInput } from '../src/domain/check-ins.ts';

const inputs: DailyInput[] = [
  { id: 'practice', name: 'Practice', type: 'check' },
  { id: 'late', name: 'Late scrolling', type: 'check' },
  { id: 'hidden', name: 'Hidden', type: 'check', hidden: true },
  { id: 'number', name: 'Minutes', type: 'number' },
];

test('only Yes extends a streak, including today’s answer as soon as it is logged', () => {
  const history = {
    '2024-02-27': { inputs: { practice: false, late: false } },
    '2024-02-28': { inputs: { practice: true } },
    '2024-02-29': { inputs: { practice: true, late: true } },
    '2024-03-01': { inputs: { practice: true, late: false } },
    '2024-03-02': { inputs: { practice: false, late: true } },
  };
  const rows = checkInStreaks(
    inputs,
    history,
    inputs.map(({ id }) => id),
    '2024-03-01',
  );
  assert.deepEqual(
    rows.map(({ id, days }) => [id, days]),
    [
      ['practice', 3],
      ['late', 0],
    ],
  );
  assert.equal(rows[1]?.recent.length, 7);
  assert.deepEqual(
    rows[1]?.recent.slice(-3).map(({ date, state }) => [date, state]),
    [
      ['2024-02-28', 'missing'],
      ['2024-02-29', 'met'],
      ['2024-03-01', 'other'],
    ],
  );
  assert.equal(checkInStreaks(inputs, history, ['practice'], '2024-03-02')[0]?.days, 0);
  // An unanswered today carries yesterday’s count; an earlier gap breaks it.
  assert.equal(checkInStreaks(inputs, history, ['late'], '2024-03-03')[0]?.days, 1);
  assert.equal(checkInStreaks(inputs, history, ['late'], '2024-03-04')[0]?.days, 0);
});

test('editing a card preserves dormant check-in references and ignores unsupported selections', () => {
  assert.deepEqual(
    checkInSelection(inputs, ['hidden', 'practice', 'deleted'], ['late', 'number', 'missing']),
    ['late', 'hidden', 'deleted'],
  );
  assert.equal(isCheckInCard({ type: 'notes', checkInIds: [] }), true);
  assert.equal(isCheckInCard({ type: 'notes' }), false);
  assert.equal(isCheckInCard({ type: 'notes', checkInIds: ['late', 'late'] }), false);
});
