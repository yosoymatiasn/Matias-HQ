import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { galleryFixture } = require('../helpers/fixtures.cjs');

async function boardGeometry(page: Page) {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  return page.locator('.portal-grid > .panel[data-reorder-item]').evaluateAll((elements) =>
    elements.map((element) => {
      const box = element.getBoundingClientRect();
      return {
        attributes: Object.fromEntries(
          [
            'class',
            'data-reorder-item',
            'data-card-default-column',
            'data-card-width',
            'data-half-card-type',
            'data-card-wide',
            'data-card-compact',
            'data-gallery-fill',
            'data-dashboard-pin',
            'data-task-drop-area',
            'data-task-drop-card',
            'data-dashboard-routine',
            'data-routine-card',
            'data-card-tint',
            'lang',
            'data-reading-default-tint',
            'hidden',
          ].map((name) => [name, element.getAttribute(name)]),
        ),
        box: { x: box.x, y: box.y, width: box.width, height: box.height },
      };
    }),
  );
}
for (const width of [1440, 1001, 1000, 390])
  test(`composed boards preserve source, pin and placement geometry at ${width}px`, async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(90000);
    for (const pinned of [true, false]) {
      const fixture = galleryFixture();
      fixture.preferences.sidebar = { pinned, open: pinned };
      fixture.dashboard.cards.push({
        id: 'tasks-pin',
        type: 'pinned',
        areaId: 'sandbox-example',
        cardId: 'tasks',
      });
      const context = await browser.newContext({
        baseURL,
        viewport: { width, height: 900 },
        reducedMotion: 'reduce',
        timezoneId: 'America/New_York',
      });
      await context.route('https://**', (route) => route.abort());
      await context.addInitScript(
        (fixture) => localStorage.setItem('personal-hq-v1', JSON.stringify(fixture)),
        fixture,
      );
      const native = await context.newPage(),
        react = await context.newPage();
      await native.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
      await react.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
      for (const route of [
        'home',
        'sandbox-example',
        'sandbox-example/tab/references',
        'spanish',
        'pinboard',
        'relationships/person/sample-person',
      ]) {
        await native.goto(`/?hq-legacy=1#${route}`);
        await react.goto(`/#${route}`);
        await expect(react.locator('[data-react-card-board]')).toHaveCount(1);
        const actual = await boardGeometry(react),
          expected = await boardGeometry(native);
        expect(
          actual.map((item) => item.attributes),
          `${route}, pinned=${pinned}`,
        ).toEqual(expected.map((item) => item.attributes));
        await expect(
          react.locator('[data-react-card-board] > [data-react-card-frame]'),
        ).toHaveCount(expected.length);
        actual.forEach((item, index) => {
          for (const axis of ['x', 'y', 'width', 'height'] as const)
            expect(
              Math.abs(item.box[axis] - expected[index].box[axis]),
              `${route} ${item.attributes['data-reorder-item']} ${axis}, pinned=${pinned}`,
            ).toBeLessThanOrEqual(1);
        });
      }
      await context.close();
    }
  });

test('keyboard card movement updates reading order without CSS reading-flow', async ({
  context,
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await context.route('https://**', (route) => route.abort());
  await context.addInitScript((fixture) => {
    if (!localStorage.getItem('personal-hq-v1'))
      localStorage.setItem('personal-hq-v1', JSON.stringify(fixture));
    const supports = CSS.supports.bind(CSS);
    CSS.supports = (condition: string, value?: string) => {
      if (condition === 'reading-flow') return false;
      return value === undefined ? supports(condition) : supports(condition, value);
    };
  }, galleryFixture());
  await page.goto('/#sandbox-example');
  const cards = page.locator('[data-react-card-board] > [data-reorder-item]:not([hidden])');
  const first = (await cards.nth(0).getAttribute('data-reorder-item'))!;
  const second = (await cards.nth(1).getAttribute('data-reorder-item'))!;
  const grip = cards.nth(1).locator('[data-card-grid-grip]');
  await grip.press('Alt+ArrowUp');
  await expect(cards.nth(0)).toHaveAttribute('data-reorder-item', second);
  await expect(cards.nth(1)).toHaveAttribute('data-reorder-item', first);
  await expect(cards.nth(0).locator('[data-card-grid-grip]')).toBeFocused();
});

test('board projections are immutable and distinguish source identity from pin placement', async ({
  context,
  page,
}) => {
  await context.route('https://**', (route) => route.abort());
  await context.addInitScript(
    (fixture) => localStorage.setItem('personal-hq-v1', JSON.stringify(fixture)),
    galleryFixture(),
  );
  await page.goto('/#home');
  const result = await page.evaluate(() => {
    const before = localStorage.getItem('personal-hq-v1');
    const view = window.hqBridge.getCardBoard(
      document.querySelector<HTMLElement>('[data-react-card-board]')!,
    )!;
    const pin = view.cards.find((card) => card.kind !== 'focus' && card.pinId === 'note-pin');
    return {
      frozen:
        Object.isFrozen(view) &&
        Object.isFrozen(view.cards) &&
        view.cards.every(
          (card) =>
            Object.isFrozen(card) &&
            (card.kind === 'focus'
              ? Object.isFrozen(card.target)
              : Object.isFrozen(card.source) && Object.isFrozen(card.upcoming)),
        ),
      pin,
      changedStorage: before !== localStorage.getItem('personal-hq-v1'),
    };
  });
  expect(result.frozen).toBe(true);
  expect(result.changedStorage).toBe(false);
  expect(result.pin).toMatchObject({
    source: { ownerId: 'sandbox-example', cardId: 'notes' },
    placementId: 'dashboard:card:note-pin',
    pinId: 'note-pin',
  });
});
