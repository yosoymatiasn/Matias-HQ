import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { album, musicFixture, setupPlayback } = require('../helpers/music.cjs');

test.skip(process.env.VITE_HQ_BETA !== 'true', 'Requires the browser-only beta build');

test.beforeEach(async ({ context }) => {
  await context.route('https://**', (route) => {
    if (new URL(route.request().url()).hostname === 'open.spotify.com')
      return route.fulfill({ contentType: 'text/html', body: '<h1>Spotify</h1>' });
    return route.abort();
  });
});

test('Music offers built-in playback and keeps Spotify in advanced setup', async ({ page }) => {
  await page.goto('/#home');
  const dock = page.locator('#music-dock');
  await dock.getByRole('button', { name: 'Music', exact: true }).click();

  const dialog = page.getByRole('dialog', { name: 'Music', exact: true });
  await expect(dialog.getByRole('textbox', { name: 'Spotify link' })).toHaveCount(0);
  await expect(dialog.getByRole('textbox', { name: 'Spotify Client ID' })).toBeHidden();
  await expect(
    dialog.getByRole('link', { name: 'Open background playlist in Spotify' }),
  ).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Play Quiet Keys' })).toBeFocused();
  await expect(dialog.getByRole('button', { name: 'Play Coffee House Bump' })).toBeVisible();

  await dialog.getByText('Advanced Spotify setup', { exact: true }).click();
  await expect(dialog.getByRole('textbox', { name: 'Spotify Client ID' })).toBeVisible();
  await expect(dialog.getByRole('combobox', { name: 'Background playlist' })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Connect Spotify', exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Disconnect Spotify' })).toHaveCount(0);

  const savedPlaylist = 'spotify:playlist:0000000000000000000003';
  await page.evaluate(
    `state.preferences.music={background:'${savedPlaylist}'};save();beginSpotifySignIn=(id)=>Promise.resolve(window.connectedClientId=id)`,
  );
  await dialog.getByRole('textbox', { name: 'Spotify Client ID' }).fill('a'.repeat(32));
  await dialog.getByRole('textbox', { name: 'Spotify Client ID' }).press('Enter');
  await expect.poll(() => page.evaluate('window.connectedClientId')).toBe('a'.repeat(32));
  expect(await page.evaluate('backgroundMusic()')).toBe(savedPlaylist);
});

test('Connected Spotify playlists sit outside setup and play and save the selected preset', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.evaluate(setupPlayback);
  await page.evaluate(
    "spotifyConnection.accessToken='fixture';spotifyConnection.expiresAt=Date.now()+120000",
  );
  const dock = page.locator('#music-dock');
  await dock.getByRole('button', { name: 'Music settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Music', exact: true });
  const playlistPanel = dialog.getByRole('region', { name: 'Spotify playlists' });
  const preset = playlistPanel.getByRole('combobox', { name: 'Background playlist' });
  const customLink = playlistPanel.getByRole('textbox', { name: 'Spotify playlist link' });
  await expect(preset.locator('option')).toHaveText([
    'Jazz for Study',
    'Peaceful Piano',
    'Deep Focus',
    'Custom playlist',
  ]);
  await expect(customLink).toBeHidden();
  await preset.selectOption('custom');
  await expect(customLink).toBeVisible();
  await preset.selectOption({ label: 'Deep Focus' });
  await expect(customLink).toBeHidden();
  const setup = dialog.locator('details').filter({ hasText: 'Advanced Spotify setup' });
  await setup.locator('summary').click();
  await expect(setup.getByRole('textbox', { name: 'Spotify Client ID' })).toBeVisible();
  await expect(setup.getByRole('combobox', { name: 'Background playlist' })).toHaveCount(0);

  await page.route('https://api.spotify.com/v1/me/player/play?*', (route) =>
    route.fulfill({ status: 204 }),
  );
  const request = page.waitForRequest('https://api.spotify.com/v1/me/player/play?*');
  await playlistPanel.getByRole('button', { name: 'Play playlist', exact: true }).click();
  expect((await request).postDataJSON()).toMatchObject({
    context_uri: 'spotify:playlist:37i9dQZF1DWZeKCadgRdKQ',
  });
  await expect(dialog).toBeHidden();
  expect(await page.evaluate('backgroundMusic()')).toBe('spotify:playlist:37i9dQZF1DWZeKCadgRdKQ');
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
