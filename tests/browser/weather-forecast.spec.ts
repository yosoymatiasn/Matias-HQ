import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
import type { Route } from '@playwright/test';
const require = createRequire(import.meta.url);
const { weatherFixture, forecastFixture } = require('../helpers/weather.cjs');
const forecastUrl = 'https://api.open-meteo.com/**';
const nwsUrl = 'https://api.weather.gov/**';
test.beforeEach(async ({ context, page }) => {
  await context.route('https://**', (r) => r.abort());
  await context.addInitScript((f) => {
    if (!localStorage.getItem('personal-hq-v1'))
      localStorage.setItem('personal-hq-v1', JSON.stringify(f));
  }, weatherFixture());
  await page.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
});
test('Forecast retains loading, hourly/day labels, literal title, NWS link, cache and close focus', async ({
  page,
  context,
}) => {
  let pending: Route | undefined,
    requests = 0;
  await context.route(forecastUrl, (r) => {
    requests++;
    pending = r;
  });
  await context.route(nwsUrl, (r) =>
    r.fulfill({
      json: { properties: { forecast: 'https://api.weather.gov/gridpoints/OKX/1,1/forecast' } },
    }),
  );
  await page.goto('/#home');
  await page.locator('[data-open-weather-forecast]').click();
  await expect(page.locator('#weather-forecast-dialog')).toHaveAttribute(
    'data-react-weather-forecast',
  );
  await expect(page.locator('[data-weather-forecast-status]')).toHaveText('Loading forecast…');
  await expect.poll(() => Boolean(pending)).toBe(true);
  await pending!.fulfill({ json: forecastFixture() });
  await expect(page.locator('#weather-forecast-title')).toHaveText('New York <home> forecast');
  await expect(page.locator('.weather-forecast-current')).toContainText('44°F');
  await expect(page.locator('.weather-forecast-current')).toContainText('Feels like 38°');
  await expect(page.locator('.weather-hour-list time')).toHaveText([
    '1 PM',
    '2 PM',
    '3 PM',
    '4 PM',
    '5 PM',
    '6 PM',
  ]);
  await expect(page.locator('.weather-day-table tbody th')).toHaveText([
    'Tomorrow',
    'Friday',
    'Saturday',
  ]);
  await expect(page.locator('.weather-day-table tbody tr').last()).toContainText('—');
  await expect(page.locator('[data-weather-detailed-forecast] a')).toHaveAttribute(
    'href',
    'https://forecast.weather.gov/MapClick.php?lat=40.7000&lon=-74.0000',
  );
  await page.getByRole('button', { name: 'Close forecast', exact: true }).click();
  await expect(page.locator('[data-open-weather-forecast]')).toBeFocused();
  await expect(page.locator('#weather-forecast-dialog')).not.toHaveAttribute(
    'data-react-weather-forecast',
  );
  await page.locator('[data-open-weather-forecast]').click();
  await expect(page.locator('.weather-forecast-current')).toContainText('44°F');
  expect(requests).toBe(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-open-weather-forecast]')).toBeFocused();
});
test('Forecast rejects late UI updates after close while retaining the completed cache', async ({
  page,
  context,
}) => {
  let forecast: Route | undefined, nws: Route | undefined;
  await context.route(forecastUrl, (r) => {
    forecast = r;
  });
  await context.route(nwsUrl, (r) => {
    nws = r;
  });
  await page.goto('/#home');
  await page.locator('[data-open-weather-forecast]').click();
  await expect.poll(() => Boolean(forecast && nws)).toBe(true);
  await page.keyboard.press('Escape');
  await forecast!.fulfill({ json: forecastFixture() });
  await nws!.fulfill({ json: { properties: { forecast: 'yes' } } });
  await expect(page.locator('#weather-forecast-dialog')).not.toHaveAttribute(
    'data-react-weather-forecast',
  );
  await expect(page.locator('#weather-forecast-dialog')).not.toBeVisible();
  await expect
    .poll(() =>
      page.evaluate('Boolean(cachedWeatherForecast(currentWeatherLocation(),new Date()))'),
    )
    .toBe(true);
  await page.locator('[data-open-weather-forecast]').click();
  await expect(page.locator('.weather-forecast-current')).toContainText('44°F');
});
test('Forecast handles malformed responses, missing NWS coverage and offline status without changing preferences', async ({
  page,
  context,
}) => {
  await context.route(forecastUrl, (r) => r.fulfill({ json: { current: {}, daily: {} } }));
  await context.route(nwsUrl, (r) => r.fulfill({ status: 404 }));
  await page.goto('/#home');
  const before = await page.evaluate("localStorage.getItem('personal-hq-v1')");
  await page.locator('[data-open-weather-forecast]').click();
  await expect(page.locator('[data-weather-forecast-status]')).toHaveText(
    'Forecast unavailable right now.',
  );
  await expect(page.locator('[data-weather-detailed-forecast]')).not.toBeVisible();
  await page.keyboard.press('Escape');
  await context.setOffline(true);
  await page.locator('[data-open-weather-forecast]').click();
  await expect(page.locator('[data-weather-forecast-status]')).toHaveText(
    'Forecast unavailable right now.',
  );
  expect(await page.evaluate("localStorage.getItem('personal-hq-v1')")).toBe(before);
});
test('Forecast preserves saved-place handoff and ignores an earlier place response', async ({
  page,
  context,
}) => {
  const pending: Route[] = [];
  await context.route(forecastUrl, (r) => {
    pending.push(r);
  });
  await context.route(nwsUrl, (r) => r.fulfill({ status: 404 }));
  await page.goto('/#home');
  await page.locator('[data-open-weather-forecast]').click();
  await page.keyboard.press('Escape');
  await page.evaluate(
    "state.preferences.savedWeatherLocations.push({name:'Madrid',latitude:40.4,longitude:-3.7,timeZone:'Europe/Madrid'});save()",
  );
  await page.locator('[data-open-weather-location]').click();
  await page.locator('[data-weather-saved-pick]').nth(1).click();
  await expect(page.locator('#weather-forecast-title')).toHaveText('Madrid forecast');
  await expect.poll(() => pending.length).toBe(2);
  await pending[0].fulfill({ json: forecastFixture() });
  await expect(page.locator('[data-weather-forecast-status]')).toHaveText('Loading forecast…');
  const data = forecastFixture();
  data.current.temperature_2m = 60;
  await pending[1].fulfill({ json: data });
  await expect(page.locator('.weather-forecast-current')).toContainText('60°F');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-open-weather-forecast]')).toBeFocused();
});
for (const width of [1440, 1001, 1000, 390])
  test(`Forecast matches native geometry at ${width}px`, async ({ browser }) => {
    for (const pinned of [true, false]) {
      const runs: any[] = [];
      for (const legacy of [true, false]) {
        const c = await browser.newContext({
          viewport: { width, height: 900 },
          reducedMotion: 'reduce',
        });
        await c.route('https://**', (r) => r.abort());
        await c.route(forecastUrl, (r) => r.fulfill({ json: forecastFixture() }));
        await c.route(nwsUrl, (r) => r.fulfill({ json: { properties: { forecast: 'yes' } } }));
        const f = weatherFixture();
        f.preferences.sidebar = { pinned, open: pinned };
        await c.addInitScript((f) => localStorage.setItem('personal-hq-v1', JSON.stringify(f)), f);
        const p = await c.newPage();
        await p.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
        await p.goto(`/${legacy ? '?hq-legacy=1' : ''}#home`);
        await p.locator('[data-open-weather-forecast]').click();
        await expect(p.locator('.weather-forecast-current')).toContainText('44°F');
        await expect(p.locator('[data-weather-detailed-forecast]')).toBeVisible();
        await p.evaluate(
          () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
        );
        runs.push(
          await p
            .locator(
              '#weather-forecast-dialog:visible,#weather-forecast-dialog :is(h2,h3,p,button,time,td,th,strong):visible',
            )
            .evaluateAll((es) =>
              es.map((e) => {
                const { x, y, width, height } = e.getBoundingClientRect();
                return { x, y, width, height };
              }),
            ),
        );
        await expect(p.getByRole('button', { name: 'Close forecast', exact: true })).toBeFocused();
        await c.close();
      }
      expect(runs[1]).toHaveLength(runs[0].length);
      runs[0].forEach((b: any, i: number) => {
        for (const k of Object.keys(b))
          expect(
            Math.abs(b[k] - runs[1][i][k]),
            `${width}/${pinned}/${i}/${k}`,
          ).toBeLessThanOrEqual(1);
      });
    }
  });
