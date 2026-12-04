import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDashboardHeaderStore } from '../src/state/dashboard-header.ts';
const initial = {
  date: 'Wednesday, December 2, 2026',
  dateTime: '2026-12-02',
  weekday: 'Wednesday',
  monthDay: 'Dec 2',
  clock: '12:00 PM',
  clockTime: '12:00',
  city: 'New York',
  weatherVisible: false,
  symbol: '',
  temperature: '',
  summary: '',
};
test('Dashboard display snapshots are immutable and unchanged publications do not notify', () => {
  const input = { ...initial },
    store = createDashboardHeaderStore(input);
  let calls = 0;
  const detach = store.subscribe(() => calls++);
  const first = store.getSnapshot();
  input.city = 'Changed externally';
  assert.equal(first.city, 'New York');
  assert.ok(Object.isFrozen(first));
  store.update({ clock: '12:00 PM' });
  assert.equal(store.getSnapshot(), first);
  assert.equal(calls, 0);
  store.update({ clock: '12:01 PM', clockTime: '12:01' });
  assert.equal(calls, 1);
  assert.equal(store.getSnapshot().city, 'New York');
  detach();
  store.update({ clock: '12:02 PM' });
  assert.equal(calls, 1);
});
test('Weather publication copies scalars and keeps the clock and hidden previous temperature intact', () => {
  const store = createDashboardHeaderStore(initial),
    patch = { weatherVisible: true, symbol: '☁', temperature: '44°F', summary: 'Cloudy' };
  store.update(patch);
  patch.summary = 'Mutated';
  assert.equal(store.getSnapshot().summary, 'Cloudy');
  store.update({ weatherVisible: false, summary: 'Forecast unavailable' });
  assert.equal(store.getSnapshot().temperature, '44°F');
  assert.equal(store.getSnapshot().clock, '12:00 PM');
  assert.equal(store.getSnapshot().weatherVisible, false);
});
