import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validHqMedia, validHqMediaReferences } from '../src/persistence/media-validation.ts';
import type { WorkspaceV1 } from '../src/persistence/workspace-v1.ts';

const photo = { id: 'photo', title: '', image: 'data:image/jpeg;base64,AA==' };
const workspace = (value: unknown) => value as WorkspaceV1;

test('media acceptance is independent of browser services and preserves legacy formats', () => {
  for (const value of [undefined, [], [photo], [{ ...photo, extension: { keep: true } }]])
    assert.equal(validHqMedia(value), true);
  for (const value of [
    null,
    {},
    [null],
    [photo, photo],
    [{ ...photo, id: '' }],
    [{ ...photo, image: 'data:image/png;base64,AA==' }],
    [{ ...photo, title: 5 }],
  ])
    assert.equal(validHqMedia(value), false);
  // Existing case-insensitive JPEG acceptance remains intentionally permissive.
  assert.equal(validHqMedia([{ ...photo, image: 'DATA:IMAGE/JPEG;BASE64,AA==' }]), true);
});

test('media references cover all card owners and visual families without changing data', () => {
  const card = { type: 'photos', items: [{ mediaId: 'photo' }] };
  const owner = { cards: [card] };
  const visual = { visual: { mediaId: 'photo' } };
  const sources = [
    { profile: { ...owner, avatar: { mediaId: 'photo' } } },
    { pinboard: owner },
    { dashboard: owner },
    { daily: owner },
    { areas: [{ ...owner, links: [] }] },
    { areas: [{ people: [owner], links: [] }] },
    { nyc: [visual] },
    { nycArchive: [visual] },
    { nycCategories: [visual] },
    { areas: [{ links: [visual] }] },
    { dashboard: { cards: [{ type: 'links', ...visual, items: [] }] } },
    { dashboard: { cards: [{ type: 'links', items: [visual] }] } },
  ];
  for (const source of sources) {
    const data = workspace({ areas: [], media: [photo], extension: { keep: true }, ...source });
    const before = JSON.stringify(data);
    assert.equal(validHqMediaReferences(data), true);
    assert.equal(JSON.stringify(data), before);
    data.media = [];
    assert.equal(validHqMediaReferences(data), false);
  }
});

test('media reference validation retains unchecked legacy values and exception behavior', () => {
  assert.equal(validHqMediaReferences(workspace({ areas: [], pinboard: [] })), true);
  assert.equal(
    validHqMediaReferences(workspace({ areas: [], profile: { avatar: { mediaId: '' } } })),
    true,
  );
  assert.equal(
    validHqMediaReferences(
      workspace({ areas: [], daily: { cards: [{ type: 'photos', items: [{}] }] } }),
    ),
    true,
  );
  assert.equal(
    validHqMediaReferences(
      workspace({ areas: [], daily: { cards: [{ type: 'photos', items: [{ mediaId: null }] }] } }),
    ),
    false,
  );
  assert.throws(
    () => validHqMediaReferences(workspace({ areas: [], daily: { cards: [{ type: 'photos' }] } })),
    TypeError,
  );
  assert.throws(() => validHqMediaReferences(workspace({})), TypeError);
});
