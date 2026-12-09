import test from 'node:test';
import assert from 'node:assert/strict';
import { dashboardGreeting } from '../src/domain/dashboard-greeting.ts';

test('greetings stay steady within local time periods and vary across dates', () => {
  const windows = [
    [0, 4, /^(Still up|Hello, night owl|Go to sleep|Welcome to the night shift)[.?]$/],
    [5, 11, /^(Good morning|Morning|Up bright and early|Ready when you are)[.?]$/],
    [12, 17, /^(Good afternoon|How’s your day going|Hello there|How’s it going)[.?]$/],
    [18, 23, /^(Good evening|Evening|How was your day|Settling in for the evening)[.?]$/],
  ] as const;
  for (const [start, end, pattern] of windows) {
    const greetings = new Set<string>();
    for (let day = 1; day <= 14; day++) {
      const greeting = dashboardGreeting(new Date(2026, 11, day, start), undefined);
      assert.match(greeting, pattern);
      assert.equal(dashboardGreeting(new Date(2026, 11, day, end, 59), undefined), greeting);
      greetings.add(greeting);
    }
    assert.ok(greetings.size > 1);
  }
});

test('the optional display name keeps the greeting’s punctuation and phrasing', () => {
  const time = new Date(2026, 11, 2, 10);
  const greeting = dashboardGreeting(time, undefined);
  assert.equal(dashboardGreeting(time, { legacy: true }), greeting);
  assert.equal(
    dashboardGreeting(time, '  Élodie  '),
    greeting.slice(0, -1) + ', Élodie' + greeting.slice(-1),
  );
});
