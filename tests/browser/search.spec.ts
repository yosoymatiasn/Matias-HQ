import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { nycFixture } = require('../helpers/fixtures.cjs');
function fixture() {
  const f = nycFixture();
  f.pinboard.cards.push({
    id: 'search-links',
    type: 'links',
    title: 'Search collection',
    items: [
      { id: 'accent', name: 'Álvaro <friend>', url: 'https://example.org/unique-keyword' },
      ...Array.from({ length: 45 }, (_, i) => ({
        id: `match-${i}`,
        name: `Match ${String(i).padStart(2, '0')}`,
        url: 'https://example.org',
      })),
    ],
  });
  return f;
}
const input = (p: Page) => p.locator('#hq-search-input');
const results = (p: Page) => p.locator('#hq-search-results button');
async function open(p: Page) {
  await p.getByRole('button', { name: 'Search HQ', exact: true }).click();
  await expect(p.locator('#hq-search')).toHaveAttribute('data-react-search');
}
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (r) => r.abort());
  await context.addInitScript((f) => {
    if (!localStorage.getItem('personal-hq-v1'))
      localStorage.setItem('personal-hq-v1', JSON.stringify(f));
  }, fixture());
});
test('Search retains current scope, accent matching, literal text, keywords and result cap', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  await open(page);
  await expect(input(page)).toBeFocused();
  await expect(page.locator('#hq-search-scope')).toHaveValue('sandbox-example');
  await expect(page.locator('#hq-search-status')).toHaveText('Find a card, link, task, or person.');
  await input(page).fill('alvaro');
  await expect(results(page)).toHaveCount(0);
  await page.locator('#hq-search-scope').selectOption('');
  await expect(results(page)).toHaveCount(1);
  await expect(results(page).first().locator('strong')).toHaveText('Álvaro <friend>');
  await input(page).fill('unique-keyword');
  await expect(results(page)).toHaveCount(1);
  await input(page).fill('match');
  await expect(results(page)).toHaveCount(40);
  await expect(page.locator('#hq-search-status')).toHaveText('Showing the first 40 matches.');
  await input(page).fill('missing query');
  await expect(page.locator('#hq-search-status')).toHaveText('No matches.');
  await page.getByRole('button', { name: 'Close search' }).click();
  await expect(page.getByRole('button', { name: 'Search HQ', exact: true })).toBeFocused();
  await expect(page.locator('#hq-search')).not.toHaveAttribute('data-react-search');
});
test('Search keyboard navigation, composition guard and Enter reveal the exact result once', async ({
  page,
}) => {
  await page.goto('/#pinboard');
  await page.keyboard.press('/');
  await expect(page.locator('#hq-search')).not.toBeVisible();
  await page.keyboard.press('Control+/');
  await expect(input(page)).toBeFocused();
  await input(page).fill('match');
  await input(page).press('ArrowDown');
  await expect(results(page).first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(results(page).nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(results(page).first()).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(input(page)).toBeFocused();
  await input(page).dispatchEvent('keydown', { key: 'Enter', isComposing: true });
  await expect(page.locator('#hq-search')).toBeVisible();
  await input(page).fill('alvaro');
  await input(page).press('Enter');
  await expect(page.locator('#hq-search')).not.toBeVisible();
  await expect(page.locator('[data-reorder-item=accent]')).toBeFocused();
  await expect(page.locator('[data-reorder-item=accent]')).toHaveClass(/hq-search-highlight/);
  await open(page);
  await input(page).fill('/');
  await expect(input(page)).toHaveValue('/');
  await page.keyboard.press('Escape');
  await expect(input(page)).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Search HQ', exact: true })).toBeFocused();
});
test('Search expands NYC destinations, clears incompatible filters and persists only the expansion', async ({
  page,
}) => {
  await page.goto('/#around-nyc');
  await page.evaluate(
    "state.nycCategories[0].collapsed=true;nycFilters.add('free');save();render()",
  );
  const before = await page.evaluate('JSON.stringify(state)');
  await open(page);
  await input(page).fill('walk');
  await input(page).press('Enter');
  await expect(page.locator('[data-nyc-category=live] [data-reorder-item=walk]')).toBeFocused();
  expect(await page.evaluate('nycFilters.size')).toBe(0);
  const after = await page.evaluate<{ nycCategories: { collapsed: boolean }[]; nyc: unknown[] }>(
    () => JSON.parse(localStorage.getItem('personal-hq-v1')!),
  );

  expect(after.nycCategories[0].collapsed).toBe(false);
  expect(after.nyc).toEqual(JSON.parse(before as string).nyc);
  await page.reload();
  await expect(page.locator('[data-nyc-category=live] [data-reorder-item=walk]')).toBeVisible();
});
test('Search opens the People directory from an Area before any people exist', async ({ page }) => {
  await page.goto('/#sandbox-example');
  await page.evaluate('state.areas=state.areas.filter(a=>a.id!==RELATIONSHIPS_ID);save();render()');
  const before = await page.evaluate('JSON.stringify(state)');
  await open(page);
  await expect(page.locator('#hq-search-scope')).toHaveValue('sandbox-example');
  await input(page).fill('people directory');
  await expect(results(page).locator('strong')).toHaveText('People directory');
  await input(page).press('Enter');
  await expect(page).toHaveURL(/#relationships\/people$/);
  await expect(page.getByRole('heading', { name: 'People directory', exact: true })).toBeVisible();
  expect(await page.evaluate('JSON.stringify(state)')).toBe(before);
});
test('Search opens reading documents and People through the existing navigation', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const reading = await page.evaluate<{ title: string }>(
    "collectHqSearchResults().find(e=>e.type==='Reading')",
  );
  await open(page);
  await input(page).fill(reading.title);
  await results(page)
    .filter({ has: page.locator('.hq-result-type', { hasText: 'Reading' }) })
    .first()
    .click();
  await expect(page.locator('#editor')).toBeVisible();
  await expect(page.locator('#edit-title')).toHaveText(reading.title);
  await page.keyboard.press('Escape');
  await open(page);
  await page.locator('#hq-search-scope').selectOption('');
  await input(page).fill('Sam Rivera');
  await results(page)
    .filter({ has: page.locator('.hq-result-type', { hasText: 'Person' }) })
    .click();
  await expect(page).toHaveURL(/#relationships\/person\/sample-person$/);
  await expect(page.locator('h1')).toHaveText('Sam Rivera');
});
test('Search retains its opening index across other-tab edits and rejects navigation after restore', async ({
  page,
  context,
}) => {
  await page.goto('/#pinboard');
  await open(page);
  await input(page).fill('alvaro');
  const other = await context.newPage();
  await other.goto('/#pinboard');
  await other.evaluate(
    "state.pinboard.cards.find(c=>c.id==='search-links').items[0].name='Renamed';save()",
  );
  await expect
    .poll(() => page.evaluate("state.pinboard.cards.find(c=>c.id==='search-links').items[0].name"))
    .toBe('Renamed');
  await expect(results(page).first().locator('strong')).toHaveText('Álvaro <friend>');
  await page.getByRole('button', { name: 'Close search' }).click();
  await open(page);
  await input(page).fill('alvaro');
  await expect(results(page)).toHaveCount(0);
  await input(page).fill('Renamed');
  await expect(results(page)).toHaveCount(1);
  await page.evaluate("state.restoreId='replaced';save()");
  await results(page).click();
  await expect(page.locator('#hq-search')).toBeVisible();
  await expect(page).toHaveURL(/#pinboard$/);
});
for (const width of [1440, 1001, 1000, 390])
  test(`Search geometry and focus match native at ${width}px`, async ({ browser }) => {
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
        await p.goto(`/${legacy ? '?hq-legacy=1' : ''}#pinboard`);
        await p.getByRole('button', { name: 'Search HQ', exact: true }).click();
        const states = [];
        for (const query of ['', 'alvaro', 'match', 'missing query']) {
          await input(p).fill(query);
          await p.evaluate(
            () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
          );
          states.push(
            await p
              .locator(
                '#hq-search:visible,#hq-search input:visible,#hq-search select:visible,#hq-search button:visible,#hq-search-status',
              )
              .evaluateAll((es) =>
                es.map((e) => {
                  const { x, y, width, height } = e.getBoundingClientRect();
                  return { x, y, width, height };
                }),
              ),
          );
          await expect(input(p)).toBeFocused();
        }
        runs.push(states);
        await c.close();
      }
      runs[0].forEach((bs: any[], mode: number) => {
        expect(runs[1][mode]).toHaveLength(bs.length);
        bs.forEach((b, i) => {
          for (const key of Object.keys(b))
            expect(
              Math.abs(b[key] - runs[1][mode][i][key]),
              `${width}/${pinned}/${mode}/${i}/${key}`,
            ).toBeLessThanOrEqual(1);
        });
      });
    }
  });
