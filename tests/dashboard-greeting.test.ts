import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dashboardGreetingView,
  displayNameLimit,
  normalizeDisplayName,
} from '../src/domain/dashboard-greeting.ts';

test('greeting retains local-hour boundaries and only emphasizes a supplied name before five', () => {
  for (const [hour, lead, emphasizeName] of [
    [0, 'Go to sleep', true],
    [4, 'Go to sleep', true],
    [5, 'Good morning', false],
    [11, 'Good morning', false],
    [12, 'Good afternoon', false],
    [17, 'Good afternoon', false],
    [18, 'Good evening', false],
    [23, 'Good evening', false],
  ] as const) {
    const date = new Date(2026, 11, 2, hour);
    assert.deepEqual(dashboardGreetingView(date, '  Riley  '), {
      lead: lead + ', ',
      name: 'Riley.',
      emphasizeName,
    });
    assert.deepEqual(dashboardGreetingView(date), {
      lead: lead + '.',
      name: '',
      emphasizeName: false,
    });
  }
});

test('a legacy extension cannot leak invalid display-name values into the greeting', () => {
  assert.equal(normalizeDisplayName('  Élodie\nRivera '), 'Élodie Rivera');
  for (const value of [undefined, { legacy: true }, '   ', 'x'.repeat(displayNameLimit + 1)]) {
    assert.equal(normalizeDisplayName(value), '');
  }
});
