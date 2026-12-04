import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { localDateOffset } from '../src/domain/calendar.ts';
import { serializeHqBackup } from '../src/persistence/workspace-storage.ts';
import type { WorkspaceV1 } from '../src/persistence/workspace-v1.ts';

const require = createRequire(import.meta.url);
const { mediaLibraryFixture } = require('./helpers/fixtures.cjs');
const { openHq } = require('./helpers/hq.cjs');

test('a synthetic v1 backup carries source IDs, Gallery previews and extension fields through restore', async () => {
  const fixture = mediaLibraryFixture() as WorkspaceV1;
  fixture.futureField = { preserve: true, legacyText: String.fromCharCode(0, 0xd800) };
  const first = openHq();
  await first.restore(serializeHqBackup(fixture));
  const backup = await first.export();
  const second = openHq();
  await second.restore(backup);
  const restored = JSON.parse(await second.export()).data as WorkspaceV1;
  assert.equal(restored.areas[0].id, fixture.areas[0].id);
  assert.equal(restored.areas[0].tasks[0].id, fixture.areas[0].tasks[0].id);
  assert.deepEqual(restored.media, fixture.media);
  assert.deepEqual(restored.futureField, fixture.futureField);
});

test('reports baseline v1 backup sizes from representative synthetic fixtures', (t) => {
  const typical = mediaLibraryFixture() as WorkspaceV1;
  const recordedDay = Object.values(typical.dayHistory ?? {})[0];
  assert.ok(recordedDay);
  const longHistory = {
    ...typical,
    dayHistory: Object.fromEntries(
      Array.from({ length: 365 }, (_, index) => [
        localDateOffset('2026-12-02', -index),
        { ...recordedDay, note: 'Reviewed today’s plan and saved a short note.' },
      ]),
    ),
  };
  // These placeholders model encoded transfer size. They are not rendered as photos.
  const galleryHeavy = {
    ...typical,
    media: Array.from({ length: 12 }, (_, index) => ({
      id: `preview-${index}`,
      title: `Sample photo ${index + 1}`,
      image: 'data:image/jpeg;base64,' + Buffer.alloc(96 * 1024, index).toString('base64'),
    })),
  };
  const sizes = [typical, longHistory, galleryHeavy].map((workspace) =>
    Buffer.byteLength(serializeHqBackup(workspace)),
  );
  assert.ok(sizes[0] < sizes[1] && sizes[1] < sizes[2]);
  t.diagnostic(`Backup JSON bytes (typical, 365 days, 12 photo previews): ${sizes.join(', ')}`);
});
