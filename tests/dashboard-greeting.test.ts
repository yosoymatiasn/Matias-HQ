import test from 'node:test';
import assert from 'node:assert/strict';
import { dashboardGreetingView } from '../src/domain/dashboard-greeting.ts';
test('greeting retains local-hour boundaries and only emphasizes the name before five', () => {
  for (const [hour, lead, emphasizeName] of [
    [0, 'Go to sleep, ', true],
    [4, 'Go to sleep, ', true],
    [5, 'Good morning, ', false],
    [11, 'Good morning, ', false],
    [12, 'Good afternoon, ', false],
    [17, 'Good afternoon, ', false],
    [18, 'Good evening, ', false],
    [23, 'Good evening, ', false],
  ] as const) {
    assert.deepEqual(dashboardGreetingView(new Date(2026, 11, 2, hour)), { lead, emphasizeName });
  }
});
