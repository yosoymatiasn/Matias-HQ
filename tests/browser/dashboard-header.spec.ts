import { expect, test } from '@playwright/test';
import type { Route } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { weatherFixture, forecastFixture } = require('../helpers/weather.cjs');
test.beforeEach(async ({ context, page }) => {
  await context.route('https://**', (r) => r.abort());
  await context.addInitScript((f) => {
    if (!localStorage.getItem('personal-hq-v1'))
      localStorage.setItem('personal-hq-v1', JSON.stringify(f));
  }, weatherFixture());
  await page.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
});
test('React Dashboard header receives cached forecast and timer updates without replacing controls or writing workspace data', async ({
  context,
  page,
}) => {
  let requests = 0;
  await context.route('https://api.open-meteo.com/**', (r) => {
    requests++;
    return r.fulfill({ json: forecastFixture() });
  });
  await page.clock.install({ time: new Date('2026-12-02T17:00:00Z') });
  await page.goto('/#home');
  await expect(page.locator('[data-react-dashboard-header]')).toHaveCount(1);
  await expect(page.locator('[data-weather-temperature]')).toHaveText('44°F');
  await expect(page.locator('[data-weather-current]')).toBeVisible();
  await expect(page.locator('[data-weather-summary]')).toContainText('Overcast');
  const workspace = await page.evaluate("localStorage.getItem('personal-hq-v1')");
  const control = await page.locator('[data-open-weather-location]').elementHandle();
  await control!.focus();
  const before = await page.locator('[data-dashboard-clock]').textContent();
  await page.clock.runFor(61000);
  await expect(page.locator('[data-dashboard-clock]')).not.toHaveText(before!);
  expect(await control!.evaluate((e) => e.isConnected)).toBe(true);
  await expect(page.locator('[data-open-weather-location]')).toBeFocused();
  expect(requests).toBe(1);
  expect(await page.evaluate("localStorage.getItem('personal-hq-v1')")).toBe(workspace);
});
test('the greeting changes at noon while a Focus draft stays open', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 2, 11, 56) });
  await page.goto('/#home');
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toHaveText(
    /^(Good morning|Morning|Up bright and early|Ready when you are)[.?]$/,
  );
  const morning = await heading.textContent();
  await page.clock.fastForward(60_000);
  await expect(heading).toHaveText(morning!);

  const intention = page.getByRole('textbox', { name: 'Today’s intention' });
  await intention.fill('Take a walk');
  await page.clock.fastForward(4 * 60_000);
  await expect(heading).toHaveText(
    /^(Good afternoon|How’s your day going|Hello there|How’s it going)[.?]$/,
  );
  await expect(intention).toBeFocused();
  await expect(intention).toHaveValue('Take a walk');
});

test('Dashboard weather display receives late responses on route return and opens each existing dialog once with close focus', async ({
  context,
  page,
}) => {
  let pending: Route | undefined;
  await context.route('https://api.open-meteo.com/**', (r) => {
    pending = r;
  });
  await page.goto('/#home');
  await expect.poll(() => Boolean(pending)).toBe(true);
  const initialForecast = pending;
  await page.goto('/#pinboard');
  await pending!.fulfill({ json: forecastFixture() });
  await page.goto('/#home');
  await expect(page.locator('[data-weather-temperature]')).toHaveText('44°F');
  await expect(page.locator('main')).not.toContainText('Bundle up in a winter coat.');
  await page.locator('[data-open-weather-forecast]').click();
  await expect.poll(() => pending !== initialForecast).toBe(true);
  await pending!.fulfill({ json: forecastFixture() });
  await expect(page.locator('#weather-forecast-dialog .weather-clothing-note')).toContainText(
    'Bundle up in a winter coat.',
  );
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-open-weather-forecast]')).toBeFocused();
  await page.locator('[data-open-weather-location]').click();
  await expect(page.locator('#weather-location-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-open-weather-location]')).toBeFocused();
});
test('Dashboard header preserves stale and missing weather presentation without touching the forecast cache', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.evaluate('refreshDashboardWeather()');
  await page.evaluate(
    "showDashboardWeather(document.querySelector('[data-dashboard-weather]'),{symbol:'☀',temperature:'72°F',text:'Clear',note:'Pack light'},'Earlier forecast')",
  );
  await expect(page.locator('[data-weather-temperature]')).toHaveText('72°F');
  await expect(page.locator('[data-weather-summary]')).toHaveText('Clear · Earlier forecast');
  await expect(page.locator('[data-open-weather-forecast]')).toHaveAttribute(
    'title',
    'Clear · Earlier forecast',
  );
  await page.evaluate(
    "showDashboardWeather(document.querySelector('[data-dashboard-weather]'),undefined,'Unavailable')",
  );
  await expect(page.locator('[data-weather-current]')).toBeHidden();
  await expect(page.locator('[data-weather-summary]')).toHaveText('Unavailable');
  await expect(page.locator('[data-weather-temperature]')).toHaveText('72°F');
});
for (const width of [1440, 1001, 1000, 390])
  test(`Dashboard header matches native geometry at ${width}px`, async ({ browser }) => {
    for (const pinned of [true, false]) {
      const runs: any[] = [];
      for (const legacy of [true, false]) {
        const c = await browser.newContext({
          viewport: { width, height: 900 },
          reducedMotion: 'reduce',
          timezoneId: 'America/New_York',
        });
        await c.route('https://**', (r) => r.abort());
        const f = weatherFixture();
        f.preferences.sidebar = { pinned, open: pinned };
        await c.addInitScript((f) => localStorage.setItem('personal-hq-v1', JSON.stringify(f)), f);
        const p = await c.newPage();
        await p.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
        await p.goto(`/${legacy ? '?hq-legacy=1' : ''}#home`);
        await expect(p.locator('.app-date-weekday')).toHaveText('Wednesday');
        await expect(p.locator('time[datetime="2026-12-02"]')).toHaveAttribute(
          'aria-label',
          'Wednesday, December 2, 2026',
        );
        await p.evaluate('refreshDashboardWeather()');
        const states = [];
        for (const mode of ['loading', 'forecast', 'stale']) {
          if (mode === 'forecast')
            await p.evaluate(
              "showDashboardWeather(document.querySelector('[data-dashboard-weather]'),{symbol:'☁',temperature:'44°F',text:'Cloudy · H 46° / L 35° · Rain 80%',note:'Bring a warm layer.'})",
            );
          if (mode === 'stale')
            await p.evaluate(
              "showDashboardWeather(document.querySelector('[data-dashboard-weather]'),{symbol:'☁',temperature:'44°F',text:'Cloudy'},'Earlier forecast')",
            );
          await p.evaluate(
            () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
          );
          states.push(
            await p
              .locator(
                '.app-top-bar,.app-day-meta,.app-day-meta :is(div,time,button,span,strong):visible',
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
