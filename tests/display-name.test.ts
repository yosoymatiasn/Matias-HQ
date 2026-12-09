import test from 'node:test';
import assert from 'node:assert/strict';
import {
  displayNameLimit,
  normalizeDisplayName,
  sidebarHomeLabel,
} from '../src/domain/display-name.ts';

test('a legacy extension cannot leak invalid display-name values into the sidebar label', () => {
  assert.equal(sidebarHomeLabel('  Riley  '), 'Riley HQ');
  assert.equal(sidebarHomeLabel({ legacy: true }), 'Personal HQ');
  assert.equal(normalizeDisplayName('  Élodie\nRivera '), 'Élodie Rivera');
  for (const value of [undefined, { legacy: true }, '   ', 'x'.repeat(displayNameLimit + 1)]) {
    assert.equal(normalizeDisplayName(value), '');
  }
});
