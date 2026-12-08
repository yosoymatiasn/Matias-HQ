import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { album, musicFixture } = require('../helpers/music.cjs');

test.skip(process.env.VITE_HQ_BETA !== 'true', 'Requires the browser-only beta build');

test.beforeEach(async ({ context }) => {
  await context.route('https://**', (route) => {
    if (new URL(route.request().url()).hostname === 'open.spotify.com')
      return route.fulfill({ contentType: 'text/html', body: '<h1>Spotify</h1>' });
    return route.abort();
  });
});

test('Music offers built-in playback before Spotify and developer setup', async ({
  context,
  page,
}) => {
  await page.goto('/#home');
  const dock = page.locator('#music-dock');
  await dock.getByRole('button', { name: 'Music', exact: true }).click();

  const dialog = page.getByRole('dialog', { name: 'Music', exact: true });
  await expect(dialog.getByRole('textbox', { name: 'Spotify link' })).toHaveCount(0);
  await expect(dialog.getByRole('textbox', { name: 'Spotify Client ID' })).toBeHidden();
  const link = dialog.getByRole('link', { name: 'Open background playlist in Spotify' });
  await expect(link).toHaveAttribute('href', /^https:\/\/open\.spotify\.com\/playlist\//);
  await expect(dialog.getByRole('button', { name: 'Play Quiet Keys' })).toBeFocused();
  const playlist = (await link.getAttribute('href'))!;
  const opened = context.waitForEvent('page');
  await link.click();
  const spotify = await opened;
  await spotify.waitForURL(playlist);
  await spotify.close();
  await expect(dialog).toBeVisible();

  await dialog.getByText('Advanced Spotify setup', { exact: true }).click();
  await expect(dialog.getByRole('textbox', { name: 'Spotify Client ID' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Connect Spotify', exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Disconnect Spotify' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();

  await page.evaluate(
    "putSpotifyConnection({clientId:'a'.repeat(32),refreshToken:'synthetic'});syncMusicDock()",
  );
  await expect(dock.getByRole('button', { name: 'Show music controls' })).toBeVisible();
  await expect(dock.getByRole('button', { name: /Play Café jazz/ })).toBeVisible();
});

test('Music attached to a task opens Spotify when the beta player is disconnected', async ({
  context,
  page,
}) => {
  await context.addInitScript((fixture) => {
    localStorage.setItem('personal-hq-v1', JSON.stringify(fixture));
  }, musicFixture());
  await page.goto('/#sandbox-example');
  const taskMusic = page.locator('[data-music-task="submit"]').first();
  await expect(taskMusic).toHaveAccessibleName(/^Open in Spotify:/);
  const opened = context.waitForEvent('page');
  await taskMusic.click();
  const spotify = await opened;
  await spotify.waitForURL(album.replace('spotify:album:', 'https://open.spotify.com/album/'));
  await expect(page.getByRole('dialog', { name: 'Music', exact: true })).toBeHidden();
  expect(await page.evaluate('Boolean(spotifySdk||musicDevice)')).toBe(false);
});
