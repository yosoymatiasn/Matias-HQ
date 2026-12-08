import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (route) => route.abort());
  await context.addInitScript((fixture) => {
    if (window.top !== window) return;
    if (!localStorage.getItem('personal-hq-v1'))
      localStorage.setItem('personal-hq-v1', JSON.stringify(fixture));
  }, migrationFixture());
});
test('main React pages navigate without invoking legacy page or card markup', async ({ page }) => {
  await page.goto('/#home');
  await expect(page.locator('#main[data-react-page]')).toHaveCount(1);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.evaluate(
    `for (const name of ['renderDashboard', 'renderDashboardBoard', 'renderPortal', 'renderPortalCardGrid', 'renderPersonProfile', 'renderPeopleDirectory', 'renderTopBar', 'portalCardMarkup', 'renderNyc', 'renderNycResults', 'nycSection']) globalThis[name] = () => { throw new Error('Unexpected legacy renderer: ' + name); }`,
  );
  for (const route of [
    'sandbox-example',
    'sandbox-example/tab/references',
    'relationships/person/sample-person',
    'relationships/people',
    'pinboard',
    'around-nyc',
    'home',
  ]) {
    await page.evaluate((route) => {
      location.hash = route;
    }, route);
    await expect(page.locator('#main[data-react-page]')).toHaveCount(1);
    await expect
      .poll(() =>
        page.evaluate(
          'window.hqBridge.getTopBar(document.querySelector("[data-top-bar-title]")).personId',
        ),
      )
      .toBe(route.includes('/person/') ? 'sample-person' : '');
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
  }
  expect(errors).toEqual([]);
  await page.getByRole('button', { name: 'Add card', exact: true }).click();
  await expect(page.locator('#editor')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Add card', exact: true })).toBeFocused();
});
test('greeting emphasis and clothing note update inside the live React hero without replacing it', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.evaluate("state.preferences.displayName = 'Riley'; refreshDashboardWeather()");
  const heading = await page.locator('[data-dashboard-greeting]').elementHandle();
  const before = await page.evaluate("localStorage.getItem('personal-hq-v1')");
  for (const [hour, text, emphasized] of [
    [4, 'Go to sleep, Riley.', true],
    [5, 'Good morning, Riley.', false],
    [12, 'Good afternoon, Riley.', false],
    [18, 'Good evening, Riley.', false],
  ] as const) {
    await page.evaluate((hour) => {
      const now = new Date();
      now.setHours(hour);
      window.eval(`refreshDashboardGreeting(new Date(${now.getTime()}))`);
    }, hour);
    await expect(page.locator('[data-dashboard-greeting]')).toHaveText(text);
    await expect(page.locator('[data-dashboard-greeting] strong')).toHaveCount(emphasized ? 1 : 0);
    expect(await heading!.evaluate((element) => element.isConnected)).toBe(true);
  }
  await page.evaluate(
    "showDashboardWeather(document.querySelector('[data-dashboard-weather]'), {symbol:'☁',temperature:'44°F',text:'Cloudy',note:'Bring a warm layer.'})",
  );
  await expect(page.locator('[data-weather-note]')).toHaveText('Bring a warm layer.');
  await expect(page.locator('[data-weather-note]')).toBeVisible();
  await page.evaluate(
    "showDashboardWeather(document.querySelector('[data-dashboard-weather]'), undefined, 'Unavailable')",
  );
  await expect(page.locator('[data-weather-note]')).toBeHidden();
  expect(await page.evaluate("localStorage.getItem('personal-hq-v1')")).toBe(before);
});
test('React page ownership cleans up across NYC and retained Sandbox pages and rejects stale page commands', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#sandbox-example');
  await page.evaluate(
    'globalThis.oldPageTarget = { route: location.hash, restoreId: state.restoreId }',
  );
  for (const route of [
    'around-nyc',
    'sandbox',
    'home',
    'relationships/people',
    'sandbox-example',
  ]) {
    await page.evaluate((route) => {
      location.hash = route;
    }, route);
    await expect
      .poll(() => page.evaluate(() => document.title))
      .toBe(
        route === 'around-nyc'
          ? 'Around Town · Personal HQ'
          : route === 'sandbox'
            ? 'Sandbox · Personal HQ'
            : route === 'home'
              ? 'Personal HQ'
              : route === 'relationships/people'
                ? 'People directory · Personal HQ'
                : 'Creative practice · Personal HQ',
      );
    await expect(page.locator('#main[data-react-page]')).toHaveCount(route === 'sandbox' ? 0 : 1);
  }
  await page.evaluate(() => {
    location.hash = 'pinboard';
  });
  await expect(page.locator('h1')).toHaveText('Pinboard');
  await page.evaluate(
    "window.hqBridge.openPageEditor(globalThis.oldPageTarget, 'new-card', document.querySelector('.portal-add-card'))",
  );
  await expect(page.locator('#editor')).not.toBeVisible();
  expect(errors).toEqual([]);
});

test('empty Dashboard first-area action creates one area and survives reload', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ baseURL });
  await context.route('https://**', (route) => route.abort());
  const page = await context.newPage();
  await page.goto('/#home');
  await expect(page.locator('#main[data-react-page]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Create your first area', exact: true }).click();
  await expect(page.locator('#fields [name=name]')).toBeFocused();
  await page.locator('#fields [name=name]').fill('My first area');
  await page.locator('#edit-form [type=submit]').click();
  await expect(page.locator('h1')).toHaveText('My first area');
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('personal-hq-v1')!).areas.length),
  ).toBe(1);
  await page.reload();
  await expect(page.locator('h1')).toHaveText('My first area');
  await page.locator('#nav a[href="#home"]').click();
  await expect(
    page.getByRole('button', { name: 'Create your first area', exact: true }),
  ).toHaveCount(0);
  await context.close();
});

test('normal startup renders the page directly without a native HTML pass', async ({
  context,
  page,
}) => {
  await context.addInitScript(() => {
    const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML')!;
    const writes: string[] = [];
    Object.defineProperty(window, 'mainHtmlWritesForTest', { value: writes });
    Object.defineProperty(Element.prototype, 'innerHTML', {
      ...descriptor,
      set(value) {
        if ((this as Element).id === 'main') writes.push(String(value));
        descriptor.set!.call(this, value);
      },
    });
  });
  for (const route of [
    'home',
    'sandbox-example',
    'around-nyc',
    'relationships/people',
    'relationships/person/sample-person',
    'pinboard',
  ]) {
    await page.goto('/#' + route);
    await expect(page.locator('#main[data-react-page]')).toHaveCount(1);
    expect(await page.evaluate('globalThis.mainHtmlWritesForTest')).toEqual([]);
  }
});
