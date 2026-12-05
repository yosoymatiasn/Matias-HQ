import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { musicFixture, setupPlayback } = require('../helpers/music.cjs');
const fixture = () => {
  const f = musicFixture();
  const card = f.areas[0].cards.find((c: any) => c.type === 'music-favorites');
  card.items[0].title = 'A literal <track> & song';
  card.items[0].artist = 'Artist & friends';
  f.dashboard.cards.push({
    id: 'favorite-pin',
    type: 'pinned',
    areaId: f.areas[0].id,
    cardId: card.id,
  });
  return f;
};
const body = (p: Page) => p.locator('[data-react-music-favorites]');
const stored = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem('personal-hq-v1')!));
const favorite = (f: any) => f.areas[0].cards.find((c: any) => c.type === 'music-favorites');
const openPlacement = async (p: Page) => {
  await p.evaluate(
    "state.areas[0].cards=state.areas[0].cards.filter(c=>c.type!=='music-favorites');state.dashboard.cards=state.dashboard.cards.filter(c=>c.id!=='favorite-pin');save();render();",
  );
  await p.evaluate(setupPlayback);
  await p.locator('[data-music-action=favorite]').click();
  await expect(p.locator('[data-react-favorite-placement]')).toBeVisible();
};
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (r) => r.abort());
  await context.addInitScript((f) => {
    if (!localStorage.getItem('personal-hq-v1'))
      localStorage.setItem('personal-hq-v1', JSON.stringify(f));
  }, fixture());
});
test('Favorites plays once, removes with pointer focus, restores Undo and persists through reload', async ({
  page,
}) => {
  await page.goto('/#home');
  await expect(body(page).locator('strong')).toHaveText('A literal <track> & song');
  await page.evaluate(
    'window.favoriteCalls=[];musicCommand=async(...args)=>{window.favoriteCalls.push(args)}',
  );
  await body(page).locator('[data-play-music]').click();
  expect(await page.evaluate('window.favoriteCalls')).toEqual([
    ['play', favorite(fixture()).items[0].id, 'A literal <track> & song'],
  ]);
  await expect(page.locator('#music-details')).toBeVisible();
  await body(page).locator('[data-remove-music-favorite]').click();
  await expect(body(page).locator('.empty')).toHaveText(
    'Save a track from the Spotify player to keep it here.',
  );
  await expect(
    page.locator('[data-dashboard-pin=favorite-pin] [data-edit-card-title]'),
  ).toBeFocused();
  expect(favorite(await stored(page)).items).toHaveLength(0);
  await page.locator('#toast-undo').click();
  await expect(body(page).locator('strong')).toHaveText('A literal <track> & song');
  await page.reload();
  await expect(body(page).locator('strong')).toHaveText('A literal <track> & song');
});
test('Favorites keyboard removal focuses Undo and source changes propagate to pinned cards', async ({
  page,
}) => {
  await page.goto('/#sandbox-example/tab/work');
  await body(page).locator('[data-remove-music-favorite]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#toast-undo')).toBeFocused();
  await page.keyboard.press('Enter');
  await page.evaluate("musicFavoritesCard().items[0].title='Updated externally';save();render()");
  await page.goto('/#home');
  await expect(body(page).locator('strong')).toHaveText('Updated externally');
});
test('Favorites placement cancels cleanly then saves to active Area tab with playback intact', async ({
  page,
}) => {
  await page.goto('/#sandbox-example/tab/references');
  await openPlacement(page);
  await expect(page.locator('[name=favoriteDestination]')).toHaveValue('sandbox-example');
  const before = await stored(page);
  await page.locator('#cancel').click();
  expect(await stored(page)).toEqual(before);
  await page.locator('[data-music-action=favorite]').click();
  await page.locator('#edit-form [type=submit]').click();
  const card = favorite(await stored(page));
  expect(card.tabId).toBe('references');
  expect(card.items[0].title).toBe('Scene <soundtrack>');
  expect(await page.evaluate('musicDevice===window.originalMusicDevice')).toBe(true);
  await page.reload();
  await expect(body(page).locator('strong')).toHaveText('Scene <soundtrack>');
});
test('Favorites can be created on Pinboard and found again after a reload', async ({ page }) => {
  await page.goto('/#pinboard');
  await openPlacement(page);
  await expect(page.locator('[name=favoriteDestination]')).toHaveValue('#pinboard');
  await page.locator('#edit-form [type=submit]').click();
  await expect(page.locator('#editor')).toBeHidden();
  await page.reload();
  expect(await page.evaluate('state.pinboard.cards.includes(musicFavoritesCard())')).toBe(true);
  const favorites = page.locator('[data-music-favorites-body][data-owner="#pinboard"]');
  await expect(favorites.getByText('Scene <soundtrack>', { exact: true })).toBeVisible();
});
test('Favorites placement keeps local selection across refresh and rejects a restored workspace', async ({
  page,
}) => {
  await page.goto('/#home');
  await openPlacement(page);
  await page.locator('[name=favoriteDestination]').selectOption('sandbox-example');
  await page.evaluate('render()');
  await expect(page.locator('[name=favoriteDestination]')).toHaveValue('sandbox-example');
  await page.evaluate("state.restoreId='new-workspace'");
  const before = await page.evaluate('JSON.stringify(state)');
  await page.locator('#edit-form [type=submit]').click();
  await expect(page.locator('#editor')).toBeVisible();
  expect(await page.evaluate('JSON.stringify(state)')).toBe(before);
});
test('Favorites placement resolves an existing card created while the dialog was open without duplicates', async ({
  page,
}) => {
  await page.goto('/#home');
  await openPlacement(page);
  await page.evaluate(
    "state.areas[0].cards.unshift(makePortalCard('music-favorites','Created elsewhere',[favoriteFromPlayback(musicPlayback)]));save()",
  );
  await page.locator('#edit-form [type=submit]').click();
  expect(
    await page.evaluate(
      "[state.dashboard,...state.areas].flatMap(p=>p.cards).filter(c=>c.type==='music-favorites').map(c=>c.items.length)",
    ),
  ).toEqual([1]);
});
for (const width of [1440, 1001, 1000, 390])
  test(`Favorites body and placement match native at ${width}px`, async ({ browser }) => {
    for (const pinned of [true, false]) {
      const runs: any[] = [];
      for (const legacy of [true, false]) {
        const c = await browser.newContext({
          viewport: { width, height: 900 },
          reducedMotion: 'reduce',
        });
        await c.route('https://**', (r) => r.abort());
        const f = fixture();
        f.preferences.sidebar = { pinned, open: pinned };
        await c.addInitScript((f) => localStorage.setItem('personal-hq-v1', JSON.stringify(f)), f);
        const p = await c.newPage();
        await p.goto(`/${legacy ? '?hq-legacy=1' : ''}#home`);
        const states = [];
        for (const mode of ['body', 'empty', 'placement']) {
          if (mode === 'empty') await p.evaluate('musicFavoritesCard().items=[];render()');
          if (mode === 'placement')
            await p.evaluate(
              "placeMusicFavorites({id:'spotify:track:0000000000000000000002',title:'Track',artist:''})",
            );
          await p.evaluate(
            () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
          );
          const selector =
            mode === 'placement'
              ? '#editor:visible,#editor :is(label,select,button,h2):visible'
              : '[data-dashboard-pin=favorite-pin], [data-dashboard-pin=favorite-pin] :is(ul,li,button,strong,small,p):visible';
          states.push(
            await p.locator(selector).evaluateAll((es) =>
              es.map((e) => {
                const { x, y, width, height } = e.getBoundingClientRect();
                return { x, y, width, height };
              }),
            ),
          );
        }
        runs.push(states);
        await c.close();
      }
      runs[0].forEach((boxes: any[], j: number) => {
        expect(runs[1][j]).toHaveLength(boxes.length);
        boxes.forEach((box, i) => {
          for (const axis of Object.keys(box))
            expect(
              Math.abs(box[axis] - runs[1][j][i][axis]),
              `${width}/${pinned}/${j}/${i}/${axis}`,
            ).toBeLessThanOrEqual(1);
        });
      });
    }
  });
