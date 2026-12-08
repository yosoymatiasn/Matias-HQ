import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
import type { Page } from '@playwright/test';
const require = createRequire(import.meta.url);
const { musicFixture, setupPlayback } = require('../helpers/music.cjs');

test.skip(process.env.VITE_HQ_BETA !== 'true', 'Requires the browser-only beta build');
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test.beforeEach(async ({ context }) => {
  await context.route('https://**', (route) => {
    if (new URL(route.request().url()).hostname === 'open.spotify.com')
      return route.fulfill({ contentType: 'text/html', body: '<h1>Spotify</h1>' });
    return route.abort();
  });
  await context.addInitScript(() => {
    const players: HTMLAudioElement[] = [];
    Object.assign(window, { testFocusAudio: players });
    window.Audio = new Proxy(window.Audio, {
      construct(target, args) {
        const player = Reflect.construct(target, args) as HTMLAudioElement;
        players.push(player);
        return player;
      },
    });
  });
});

function playback(page: Page) {
  return page.evaluate(() => {
    const players = (window as Window & { testFocusAudio?: HTMLAudioElement[] }).testFocusAudio!;
    const audio = players[0];
    return {
      count: players.length,
      playing: Boolean(audio && !audio.paused),
      time: audio?.currentTime ?? 0,
      source: audio?.src ?? '',
      volume: audio?.volume,
      loop: audio?.loop,
    };
  });
}

test('focus music loads on play, continues across pages, and switches to the coffeehouse track', async ({
  page,
}) => {
  const requested: string[] = [];
  page.on('request', (request) => {
    if (/\.m4a$/.test(request.url())) requested.push(request.url());
  });
  await page.goto('/#home');
  const dock = page.locator('#music-dock');
  await dock.getByRole('button', { name: 'Music', exact: true }).tap();
  const dialog = page.getByRole('dialog', { name: 'Music', exact: true });
  await expect(dialog.getByRole('button', { name: 'Play Quiet Keys' })).toBeFocused();
  expect(requested).toEqual([]);
  expect((await playback(page)).count).toBe(0);

  await dialog.getByRole('button', { name: 'Play Quiet Keys' }).tap();
  await expect(dialog.getByRole('button', { name: 'Pause Quiet Keys' })).toBeVisible();
  await expect.poll(async () => (await playback(page)).time).toBeGreaterThan(0.05);
  expect(await playback(page)).toMatchObject({ count: 1, playing: true, volume: 0.45, loop: true });
  expect(requested.some((url) => /quiet-keys.*\.m4a$/.test(url))).toBe(true);

  const volume = dialog.getByRole('slider', { name: 'Volume' });
  await volume.press('Home');
  await volume.press('ArrowRight');
  await expect.poll(async () => (await playback(page)).volume).toBeCloseTo(0.01);
  await dialog.getByRole('button', { name: 'Close', exact: true }).tap();
  const before = (await playback(page)).time;
  await page.evaluate(() => (location.hash = '#pinboard'));
  await expect(page.getByRole('heading', { name: 'Pinboard', exact: true })).toBeVisible();
  await expect.poll(async () => (await playback(page)).time).toBeGreaterThan(before);

  await dock.getByRole('button', { name: 'Pause Quiet Keys' }).tap();
  await expect(dock.getByRole('button', { name: 'Play Quiet Keys' })).toBeVisible();
  expect((await playback(page)).playing).toBe(false);
  await dock.getByRole('button', { name: 'Play Quiet Keys' }).tap();
  await expect(dock.getByRole('button', { name: 'Pause Quiet Keys' })).toBeVisible();

  await dock.getByRole('button', { name: 'Music', exact: true }).tap();
  await dialog.getByRole('button', { name: 'Play Slow Current' }).tap();
  await expect(dialog.getByRole('button', { name: 'Pause Slow Current' })).toBeVisible();
  expect(await playback(page)).toMatchObject({
    count: 1,
    source: expect.stringMatching(/slow-current.*\.m4a$/),
  });
  await dialog.getByRole('button', { name: 'Play Coffee House Bump' }).tap();
  await expect(dialog.getByRole('button', { name: 'Pause Coffee House Bump' })).toBeVisible();
  await expect.poll(async () => (await playback(page)).time).toBeGreaterThan(0.05);
  expect(await playback(page)).toMatchObject({
    count: 1,
    playing: true,
    source: expect.stringMatching(/coffee-house-bump.*\.m4a$/),
  });
});

test('focus music waits for Spotify to pause and yields when Spotify begins playing', async ({
  page,
  context,
}) => {
  await context.addInitScript((fixture) => {
    localStorage.setItem('personal-hq-v1', JSON.stringify(fixture));
  }, musicFixture());
  await page.goto('/#home');
  await page.evaluate(setupPlayback);
  await page.evaluate(`
    musicPlayback.paused = false;
    musicDevice.player.pause = () => new Promise((resolve) => {
      window.musicCalls.push(['pause']);
      window.finishSpotifyPause = resolve;
    });
    syncMusicDock();
  `);
  await page.locator('[data-music-action=settings]').tap();
  const dialog = page.getByRole('dialog', { name: 'Music', exact: true });
  await dialog.getByRole('button', { name: 'Play Quiet Keys' }).tap();
  await expect(dialog.getByRole('button', { name: 'Cancel Quiet Keys' })).toBeVisible();
  expect(await page.evaluate('window.musicCalls')).toEqual([['pause']]);
  expect((await playback(page)).count).toBe(0);
  await page.evaluate('window.finishSpotifyPause()');
  await expect(dialog.getByRole('button', { name: 'Pause Quiet Keys' })).toBeVisible();
  expect((await playback(page)).playing).toBe(true);
  await page.evaluate('updateMusicPlayback({...musicPlayback, paused:false})');
  await expect(dialog.getByRole('button', { name: 'Play Quiet Keys' })).toBeVisible();
  expect((await playback(page)).playing).toBe(false);
});

test('focus music uses device volume when the browser prevents volume changes', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const nativeVolume = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume')!;
    Object.defineProperty(HTMLMediaElement.prototype, 'volume', {
      ...nativeVolume,
      set() {},
    });
  });
  await page.goto('/#home');
  await page.locator('#music-dock').getByRole('button', { name: 'Music', exact: true }).tap();
  const dialog = page.getByRole('dialog', { name: 'Music', exact: true });
  await dialog.getByRole('button', { name: 'Play Quiet Keys' }).tap();
  await expect(dialog.getByRole('button', { name: 'Pause Quiet Keys' })).toBeVisible();
  await expect(dialog.getByText('Use your device’s volume controls.')).toBeVisible();
  await expect(dialog.getByRole('slider', { name: 'Volume' })).toHaveCount(0);
});
