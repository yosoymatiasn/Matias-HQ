import { expect, test } from '@playwright/test';
import type { Locator } from '@playwright/test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { weatherFixture, forecastFixture } = require('../helpers/weather.cjs');

test.use({ isMobile: true, hasTouch: true, reducedMotion: 'reduce', deviceScaleFactor: 1 });

const beta = process.env.VITE_HQ_BETA === 'true';

test.beforeEach(async ({ context, page }) => {
  await context.route('https://**', (route) =>
    new URL(route.request().url()).hostname === 'api.open-meteo.com'
      ? route.fulfill({ json: forecastFixture() })
      : route.abort(),
  );
  const fixture = weatherFixture();
  fixture.preferences.savedWeatherLocations[0].name = 'New York';
  await context.addInitScript((data) => {
    if (window.top === window && !localStorage.getItem('personal-hq-v1'))
      localStorage.setItem('personal-hq-v1', JSON.stringify(data));
  }, fixture);
  page.on('pageerror', (error) => {
    throw error;
  });
});

async function lineCount(element: Locator) {
  return element.evaluate((node) => {
    const text = new Range();
    text.selectNodeContents(node.firstChild!);
    return new Set([...text.getClientRects()].map(({ top }) => top)).size;
  });
}

async function reachable(element: Locator) {
  return element.evaluate((node) => {
    const { x, y, width, height } = node.getBoundingClientRect();
    return node.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  });
}

for (const viewport of [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
]) {
  test('phone header, playback and drawer at ' + viewport.width + ' px', async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/#home');
    await expect(page.locator('[data-weather-current]')).toBeVisible();
    if (viewport.width !== 390) expect(await lineCount(page.locator('.weather-city'))).toBe(1);
    const forecast = page.getByRole('button', { name: 'Open forecast for New York' });
    const city = page.getByRole('button', { name: 'Change weather location, New York' });
    const [forecastBox, cityBox, toolbarBox] = await Promise.all([
      forecast.boundingBox(),
      city.boundingBox(),
      page.locator('.app-top-actions').boundingBox(),
    ]);
    if (viewport.width === 320) {
      expect(forecastBox!.y).toBeGreaterThanOrEqual(toolbarBox!.y + toolbarBox!.height);
    } else {
      expect(cityBox!.x + cityBox!.width).toBeLessThanOrEqual(toolbarBox!.x);
    }
    expect(forecastBox!.height).toBeGreaterThanOrEqual(44);
    expect(cityBox!.width).toBeGreaterThanOrEqual(44);
    expect(cityBox!.x).toBeGreaterThanOrEqual(forecastBox!.x + forecastBox!.width - 1);
    await forecast.tap();
    await page.getByRole('button', { name: 'Close forecast' }).tap();
    await expect(forecast).toBeFocused();
    await city.tap();
    await expect(page.locator('#weather-location-dialog')).toBeVisible();
    const savedCity = page.locator('[data-weather-saved-pick]').first();
    const search = page.getByRole('searchbox', { name: 'Search for a city' });
    await expect(savedCity).toBeFocused();
    expect((await savedCity.boundingBox())!.y).toBeLessThan((await search.boundingBox())!.y);
    await search.tap();
    await expect(search).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(city).toBeFocused();

    const main = page.locator('#main');
    const dock = page.locator('#music-dock');
    const collapsed = (await dock.boundingBox())!;
    expect(collapsed.height).toBeLessThanOrEqual(60);
    if (beta) {
      await dock.getByRole('button', { name: 'Music', exact: true }).tap();
      const music = page.getByRole('dialog', { name: 'Music', exact: true });
      await expect(music.getByRole('button', { name: 'Play Coffee House Bump' })).toBeVisible();
      await expect(
        music.getByRole('link', { name: 'Open background playlist in Spotify' }),
      ).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(music).toBeHidden();
    } else {
      await dock.getByRole('button', { name: 'Show music controls' }).tap();
      await expect(dock.getByRole('button', { name: 'Hide music controls' })).toBeVisible();
      const expanded = (await dock.boundingBox())!;
      expect(expanded.height).toBeGreaterThan(collapsed.height);
      const viewportOfPage = (await main.boundingBox())!;
      expect(viewportOfPage.y + viewportOfPage.height).toBeCloseTo(expanded.y, 0);
    }
    expect(await main.evaluate((node) => node.scrollWidth)).toBe(viewport.width);
    await main.evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    expect(await main.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);

    await page.locator('#sidebar-toggle').tap();
    const navigation = page.locator('#nav');
    expect(
      await navigation.evaluate((nav) => ({
        overflowX: getComputedStyle(nav).overflowX,
        overflowY: getComputedStyle(nav).overflowY,
        horizontalTravel: nav.scrollWidth - nav.clientWidth,
      })),
    ).toEqual({ overflowX: 'hidden', overflowY: 'auto', horizontalTravel: 0 });
    if (beta) {
      await expect(page.locator('#sidebar-backups')).toBeHidden();
      await expect(
        page.locator('#sidebar').getByRole('link', { name: 'Help', exact: true }),
      ).toHaveCount(0);
    } else {
      await page.locator('#sidebar-dev-open').tap();
      const dev = page.locator('#dev-panel');
      await expect(dev).toBeVisible();
      await dev.getByRole('button', { name: 'Close Dev' }).tap();
      await expect(page.locator('#sidebar-dev-open')).toBeFocused();
    }
    await page.locator('#nav a[href="/areas/creative-practice"]').tap();
    await expect(page.locator('#sidebar-toggle')).toHaveAttribute('aria-expanded', 'false');
    await expect(
      page.getByRole('heading', { name: 'Creative practice', exact: true }),
    ).toBeVisible();
    expect(
      await lineCount(page.getByRole('heading', { name: 'Creative practice', exact: true })),
    ).toBeLessThanOrEqual(2);
    expect(await main.evaluate((node) => node.scrollTop)).toBe(0);
    await page.locator('#account-menu summary').tap();
    await expect(page.locator('#account-menu')).toHaveAttribute('open', '');

    await page.goto('/#relationships/person/sample-person');
    const person = page.getByRole('heading', { name: 'Sam Rivera', exact: true });
    await expect(person).toBeVisible();
    expect(await lineCount(person)).toBeLessThanOrEqual(2);
    expect(await reachable(page.locator('#account-menu summary'))).toBe(true);
  });
}

for (const { viewport, insets } of [
  { viewport: { width: 320, height: 568 }, insets: { top: 0, right: 0, bottom: 0, left: 0 } },
  { viewport: { width: 390, height: 844 }, insets: { top: 30, right: 0, bottom: 34, left: 0 } },
  { viewport: { width: 844, height: 390 }, insets: { top: 0, right: 44, bottom: 21, left: 44 } },
]) {
  test(
    'installed app keeps usable space around the screen at ' + viewport.width + ' px',
    async ({ context, page }) => {
      await page.setViewportSize(viewport);
      await context.addInitScript(() => {
        Object.defineProperty(navigator, 'standalone', { value: true });
      });
      const browser = await context.newCDPSession(page);
      await browser.send('Emulation.setSafeAreaInsetsOverride', { insets });
      await page.goto('/#home');

      const main = page.locator('#main');
      const header = page.locator('.app-top-bar');
      const dock = page.locator('#music-dock');
      const toggle = page.locator('#sidebar-toggle');
      const play = beta
        ? dock.getByRole('button', { name: 'Music', exact: true })
        : dock.locator('.music-play');
      await expect(page.locator('html')).toHaveAttribute('data-standalone', '');
      await expect(dock).toHaveCSS('border-radius', '16px');
      const headerBox = (await header.boundingBox())!;
      const dockBox = (await dock.boundingBox())!;
      const toggleBox = (await toggle.boundingBox())!;
      const playBox = (await play.boundingBox())!;
      expect(headerBox.x).toBeGreaterThanOrEqual(Math.max(18, insets.left + 8));
      expect(headerBox.y).toBeGreaterThanOrEqual(Math.max(16, insets.top + 8));
      expect(dockBox.x).toBeCloseTo(headerBox.x, 0);
      expect(viewport.width - dockBox.x - dockBox.width).toBeGreaterThanOrEqual(
        Math.max(18, insets.right + 8) - 1,
      );
      expect(viewport.height - dockBox.y - dockBox.height).toBeGreaterThanOrEqual(
        Math.max(14, insets.bottom + 8),
      );
      expect(toggleBox.x).toBeGreaterThan(dockBox.x);
      expect(playBox.x + playBox.width).toBeLessThan(dockBox.x + dockBox.width);
      expect(await reachable(toggle)).toBe(true);
      expect(await reachable(play)).toBe(true);
      expect(await main.evaluate((node) => node.scrollWidth)).toBe(viewport.width);

      if (!beta) {
        await dock.getByRole('button', { name: 'Show music controls' }).tap();
        await expect(dock.getByRole('button', { name: 'Hide music controls' })).toBeVisible();
        const expanded = (await dock.boundingBox())!;
        const mainBox = (await main.boundingBox())!;
        expect(expanded.y + expanded.height).toBeCloseTo(dockBox.y + dockBox.height, 0);
        expect(expanded.y - (mainBox.y + mainBox.height)).toBeCloseTo(8, 0);
      }
      await toggle.tap();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      const drawerToggleBox = (await toggle.boundingBox())!;
      expect(drawerToggleBox.x).toBeCloseTo(headerBox.x, 0);
      expect(drawerToggleBox.y).toBeCloseTo(headerBox.y, 0);
      expect(await reachable(toggle)).toBe(true);
    },
  );
}

for (const viewport of [
  { width: 320, height: 568 },
  { width: 667, height: 375 },
]) {
  test('phone task editing and completion at ' + viewport.width + ' px', async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/#sandbox-example');
    await page.locator('[data-react-task-body] [data-inline-task-details]').first().tap();
    const editor = page.locator('#editor');
    await expect(editor).toBeVisible();
    await editor.locator('.editor-disclosure summary').first().tap();
    const fields = editor.locator('#fields');
    expect(await fields.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true);
    const save = editor.getByRole('button', { name: 'Save changes', exact: true });
    const cancel = editor.getByRole('button', { name: 'Cancel', exact: true });
    expect(await reachable(save)).toBe(true);
    expect(await reachable(cancel)).toBe(true);
    await fields.evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    expect(await reachable(save)).toBe(true);
    expect(await reachable(cancel)).toBe(true);
    await editor.getByLabel('Task', { exact: true }).fill('Verified mobile task');
    await save.tap();
    await expect(editor).toBeHidden();
    const card = page.locator('.panel[data-reorder-item="tasks"]');
    await expect(
      card.getByRole('button', { name: 'Edit title of Verified mobile task' }),
    ).toBeVisible();

    const label = card.locator('.task-completion:has(#c-submit)');
    const hitArea = (await label.boundingBox())!;
    expect(hitArea.width).toBeGreaterThanOrEqual(44);
    expect(hitArea.height).toBeGreaterThanOrEqual(44);
    await label.tap({ position: { x: 5, y: 20 } });
    await expect(card.getByText('Completed (2)', { exact: true })).toBeVisible();
  });
}
