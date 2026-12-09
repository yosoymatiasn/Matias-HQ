import { expect, test } from '@playwright/test';
import type { Page, Route } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { weatherFixture, forecastFixture } = require('../helpers/weather.cjs');
const geocode = 'https://geocoding-api.open-meteo.com/**';
const madrid = {
  name: 'Madrid <city>',
  admin1: 'Madrid',
  country: 'Spain',
  latitude: 40.4,
  longitude: -3.7,
  timezone: 'Europe/Madrid',
};
const city = (p: Page) => p.getByRole('searchbox', { name: 'Search for a city' });
const rows = (p: Page) => p.locator('[data-weather-saved-list] > li');
const stored = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem('personal-hq-v1')!));
async function open(p: Page) {
  await p.locator('[data-open-weather-location]').click();
  await expect(p.locator('#weather-location-dialog')).toHaveAttribute(
    'data-react-weather-locations',
  );
}
test.beforeEach(async ({ page, context }) => {
  await context.route('https://**', (r) => r.abort());
  await context.route('https://api.open-meteo.com/**', (r) =>
    r.fulfill({ json: forecastFixture() }),
  );
  await context.route('https://api.weather.gov/**', (r) => r.fulfill({ status: 404 }));
  await context.addInitScript((f) => {
    if (!localStorage.getItem('personal-hq-v1'))
      localStorage.setItem('personal-hq-v1', JSON.stringify(f));
  }, weatherFixture());
  await page.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
});
test('Weather search validates cities, saves once, preserves drafts and focuses the saved place', async ({
  page,
  context,
}) => {
  await context.route(geocode, (r) =>
    r.fulfill({ json: { results: [madrid, { ...madrid, name: 'Invalid', latitude: 200 }] } }),
  );
  await page.goto('/#home');
  await open(page);
  await expect(city(page)).toBeFocused();
  await expect(city(page)).toHaveAttribute('maxlength', '80');
  await expect(city(page)).toHaveAttribute('minlength', '2');
  await city(page).fill('Madrid');
  await city(page).press('Enter');
  await expect(page.locator('[data-weather-location-status]')).toHaveText('1 match');
  await expect(page.locator('[data-weather-location-results]')).toContainText('Madrid <city>');
  await page
    .getByRole('button', { name: 'Save Madrid <city>, Madrid, Spain', exact: true })
    .click();
  await expect(city(page)).toHaveValue('');
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).last().locator('[data-weather-saved-pick]')).toBeFocused();
  expect((await stored(page)).preferences.savedWeatherLocations[1]).toEqual({
    name: 'Madrid <city>',
    latitude: 40.4,
    longitude: -3.7,
    timeZone: 'Europe/Madrid',
    region: 'Madrid, Spain',
  });
  await city(page).fill('Madrid');
  await city(page).press('Enter');
  await expect(page.locator('[data-weather-save]')).toBeDisabled();
  await page.evaluate('render()');
  await expect(city(page)).toHaveValue('Madrid');
  await page.getByRole('button', { name: 'Close weather location' }).click();
  await expect(page.locator('[data-open-weather-location]')).toBeFocused();
  await page.reload();
  await open(page);
  await expect(rows(page)).toHaveCount(2);
});
test('The Dashboard immediately follows the first and new default location with requests in flight', async ({
  page,
  context,
}) => {
  const paris = {
    ...madrid,
    name: 'Paris',
    admin1: 'Île-de-France',
    country: 'France',
    latitude: 48.8,
    longitude: 2.3,
    timezone: 'Europe/Paris',
  };
  const forecasts = new Map<string, Route>();
  await context.route('https://api.open-meteo.com/**', (route) => {
    const lat = new URL(route.request().url()).searchParams.get('latitude')!;
    forecasts.set(Number(lat).toString(), route);
  });
  await context.route(geocode, (route) => {
    const name = new URL(route.request().url()).searchParams.get('name');
    return route.fulfill({ json: { results: [name === 'Madrid' ? madrid : paris] } });
  });
  await page.goto('/#home');
  await page.evaluate('state.preferences.savedWeatherLocations=[];save();render()');
  const picker = page.locator('[data-open-weather-location]');
  const forecast = page.locator('[data-open-weather-forecast]');
  await expect(picker).toHaveAccessibleName('Set weather location');
  await expect(forecast).toBeHidden();

  async function add(name: string, label: string) {
    await city(page).fill(name);
    await city(page).press('Enter');
    await page.getByRole('button', { name: label, exact: true }).click();
  }
  const close = () => page.getByRole('button', { name: 'Close weather location' }).click();

  await open(page);
  await add('Madrid', 'Save Madrid <city>, Madrid, Spain');
  await close();
  await expect(picker).toHaveAccessibleName('Change weather location, Madrid <city>');
  await expect(forecast).toHaveAccessibleName('Open forecast for Madrid <city>');
  await expect.poll(() => forecasts.has('40.4')).toBe(true);

  await open(page);
  await add('Paris', 'Save Paris, Île-de-France, France');
  await rows(page).last().locator('[data-reorder-handle]').press('ArrowUp');
  await close();
  await expect(picker).toHaveAccessibleName('Change weather location, Paris');
  await expect(forecast).toHaveAccessibleName('Open forecast for Paris');
  await expect.poll(() => forecasts.has('48.8')).toBe(true);
  const parisForecast = forecastFixture();
  parisForecast.current.temperature_2m = 64;
  await forecasts.get('48.8')!.fulfill({ json: parisForecast });
  await expect(forecast.locator('[data-weather-temperature]')).toHaveText('64°F');

  await forecasts.get('40.4')!.fulfill({ json: forecastFixture() });
  await open(page);
  await expect(rows(page).last().locator('.weather-saved-reading')).toHaveText('44°F');
  await close();
  await expect(picker).toHaveAccessibleName('Change weather location, Paris');
  await expect(forecast.locator('[data-weather-temperature]')).toHaveText('64°F');
});

test('Weather discards superseded/closed search responses and shows no-match and failure states', async ({
  page,
  context,
}) => {
  const pending: Route[] = [];
  await context.route(geocode, (r) => {
    pending.push(r);
  });
  await page.goto('/#home');
  await open(page);
  await city(page).fill('Madrid');
  await city(page).press('Enter');
  await expect.poll(() => pending.length).toBe(1);
  await city(page).fill('Paris');
  await city(page).press('Enter');
  await expect.poll(() => pending.length).toBe(2);
  await pending[0].fulfill({ json: { results: [madrid] } });
  await expect(page.locator('[data-weather-location-results] li')).toHaveCount(0);
  await pending[1].fulfill({ json: { results: [] } });
  await expect(page.locator('[data-weather-location-status]')).toHaveText(
    'No matching cities. Try a nearby city or add the country.',
  );
  await city(page).press('Enter');
  await expect.poll(() => pending.length).toBe(3);
  await pending[2].fulfill({ status: 500 });
  await expect(page.locator('[data-weather-location-status]')).toHaveText(
    'City search is unavailable. Try again in a moment.',
  );
  await city(page).press('Enter');
  await expect.poll(() => pending.length).toBe(4);
  await page.getByRole('button', { name: 'Close weather location' }).click();
  await pending[3].fulfill({ json: { results: [madrid] } });
  await open(page);
  await expect(city(page)).toHaveValue('');
  await expect(page.locator('[data-weather-location-results] li')).toHaveCount(0);
});
test('Saved weather reorders defaults and DST offsets, preserves grip focus, removes and opens forecasts', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.evaluate(
    "state.preferences.savedWeatherLocations.push({name:'Madrid',latitude:40.4,longitude:-3.7,timeZone:'Europe/Madrid'});save()",
  );
  await open(page);
  await expect(rows(page).nth(1).locator('.weather-time-difference')).toContainText('+6h');
  await rows(page).nth(1).locator('[data-reorder-handle]').press('ArrowUp');
  await expect(rows(page).first().locator('[data-reorder-handle]')).toBeFocused();
  await expect(page.locator('[data-weather-location-status]')).toHaveText(
    'Madrid is now the default.',
  );
  await expect(rows(page).nth(1).locator('.weather-time-difference')).toContainText('−6h');
  expect((await stored(page)).preferences.savedWeatherLocations[0].name).toBe('Madrid');
  await rows(page).nth(1).locator('[data-weather-remove]').click();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first().locator('[data-weather-saved-pick]')).toBeFocused();
  await expect(rows(page).first().locator('[data-reorder-handle]')).toBeDisabled();
  await rows(page).first().locator('[data-weather-saved-pick]').click();
  await expect(page.locator('#weather-forecast-title')).toHaveText('Madrid forecast');
  await page.keyboard.press('Escape');
  await open(page);
  await rows(page).first().locator('[data-weather-remove]').click();
  await expect(city(page)).toBeFocused();
  await expect(page.locator('[data-weather-saved-section]')).not.toBeVisible();
  await page.reload();
  expect((await stored(page)).preferences.savedWeatherLocations).toEqual([]);
});
test('Saved weather pointer reorder supports cancellation and persists the committed order', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.evaluate(
    "state.preferences.savedWeatherLocations.push({name:'Madrid',latitude:40.4,longitude:-3.7,timeZone:'Europe/Madrid'});save()",
  );
  await open(page);
  async function drag(cancel: boolean) {
    const from = await rows(page).nth(1).locator('[data-reorder-handle]').boundingBox(),
      to = await rows(page).first().boundingBox();
    await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
    await page.mouse.down();
    await page.mouse.move(to!.x + 30, to!.y + 8, { steps: 8 });
    if (cancel) await page.keyboard.press('Escape');
    await page.mouse.up();
  }
  await drag(true);
  expect((await stored(page)).preferences.savedWeatherLocations[0].name).toBe('New York <home>');
  await drag(false);
  expect((await stored(page)).preferences.savedWeatherLocations[0].name).toBe('Madrid');
  await page.reload();
  await open(page);
  await expect(rows(page).first()).toContainText('Madrid');
});
test('Weather stale restore and closed sessions cannot save search results; quota failures remain exportable', async ({
  page,
  context,
}) => {
  await context.route(geocode, (r) => r.fulfill({ json: { results: [madrid] } }));
  await page.goto('/#home');
  await open(page);
  await city(page).fill('Madrid');
  await city(page).press('Enter');
  await expect(page.locator('[data-weather-save]')).toBeVisible();
  await page.evaluate("state.restoreId='new';save()");
  await page.locator('[data-weather-save]').click();
  expect((await stored(page)).preferences.savedWeatherLocations).toHaveLength(1);
  await page.getByRole('button', { name: 'Close weather location' }).click();
  await open(page);
  await city(page).fill('Madrid');
  await city(page).press('Enter');
  await expect(page.locator('[data-weather-save]')).toBeVisible();
  const before = await stored(page);
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'personal-hq-v1') throw new DOMException('Full', 'QuotaExceededError');
      set.call(this, k, v);
    };
  });
  await page.locator('[data-weather-save]').click();
  await expect(rows(page)).toHaveCount(2);
  expect(await stored(page)).toEqual(before);
  const downloaded = page.waitForEvent('download');
  await page.evaluate(() => window.hqBridge.exportBackup());
  const stream = await (await downloaded).createReadStream();
  let raw = '';
  for await (const chunk of stream!) raw += chunk;
  expect(JSON.parse(raw).data.preferences.savedWeatherLocations).toHaveLength(2);
});
for (const width of [1440, 1001, 1000, 390])
  test(`Weather location geometry matches native at ${width}px`, async ({ browser }) => {
    for (const pinned of [true, false]) {
      const runs: any[] = [];
      for (const legacy of [true, false]) {
        const c = await browser.newContext({
          viewport: { width, height: 900 },
          reducedMotion: 'reduce',
        });
        await c.route('https://**', (r) => r.abort());
        await c.route('https://api.open-meteo.com/**', (r) =>
          r.fulfill({ json: forecastFixture() }),
        );
        await c.route(geocode, (r) => r.fulfill({ json: { results: [madrid] } }));
        const f = weatherFixture();
        f.preferences.sidebar = { pinned, open: pinned };
        await c.addInitScript((f) => localStorage.setItem('personal-hq-v1', JSON.stringify(f)), f);
        const p = await c.newPage();
        await p.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
        await p.goto(`/${legacy ? '?hq-legacy=1' : ''}#home`);
        await p.locator('[data-open-weather-location]').click();
        if (width <= 700) {
          await expect(rows(p).first().locator('[data-weather-saved-pick]')).toBeFocused();
        } else {
          await expect(city(p)).toBeFocused();
        }
        const states = [];
        for (const stage of ['saved', 'matches', 'added']) {
          if (stage === 'matches') {
            await city(p).fill('Madrid');
            await city(p).press('Enter');
            await expect(p.locator('[data-weather-save]')).toBeVisible();
          }
          if (stage === 'added') {
            await p.locator('[data-weather-save]').click();
            await expect(rows(p)).toHaveCount(2);
          }
          await expect(p.locator('[data-weather-saved-reading]').first()).toHaveText('44°F');
          await p.evaluate(
            () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
          );
          states.push(
            await p
              .locator(
                '#weather-location-dialog:visible,#weather-location-dialog :is(h2,h3,p,button,input,li):visible',
              )
              .evaluateAll((es) =>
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
      runs[0].forEach((bs: any[], mode: number) => {
        expect(runs[1][mode]).toHaveLength(bs.length);
        bs.forEach((b, i) => {
          for (const k of Object.keys(b))
            expect(
              Math.abs(b[k] - runs[1][mode][i][k]),
              `${width}/${pinned}/${mode}/${i}/${k}`,
            ).toBeLessThanOrEqual(1);
        });
      });
    }
  });
