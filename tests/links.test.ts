import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeLink } from '../src/domain/links.ts';

test('web and Obsidian links retain their distinct opening and icon behavior', () => {
  assert.deepEqual(describeLink({ id: 'web', name: 'Example', url: 'https://example.org/path' }), {
    external: true,
    subtitle: 'example.org',
    visual: { kind: 'automatic', text: 'E', favicon: undefined },
  });
  assert.deepEqual(
    describeLink({
      id: 'note',
      name: '📓 Notes',
      url: 'obsidian://open?vault=Notes&file=Practice',
    }),
    {
      external: false,
      subtitle: 'Obsidian',
      visual: { kind: 'automatic', text: '📓', favicon: undefined },
    },
  );
});

test('link visuals retain image, custom icon, hidden icon and automatic fallback precedence', () => {
  const link = { id: 'a', name: '', url: 'https://example.org' };
  assert.deepEqual(
    describeLink({ ...link, image: 'preview', visual: { icon: '★', hideFavicon: true } }).visual,
    { kind: 'photo', src: 'preview' },
  );
  assert.deepEqual(describeLink({ ...link, visual: { icon: '★', hideFavicon: true } }).visual, {
    kind: 'icon',
    text: '★',
  });
  assert.deepEqual(describeLink({ ...link, visual: { hideFavicon: true } }).visual, {
    kind: 'none',
  });
  assert.deepEqual(describeLink({ ...link, visual: { hideFavicon: false } }).visual, {
    kind: 'automatic',
    text: '↗',
    favicon: 'https://example.org/favicon.ico',
  });
});
