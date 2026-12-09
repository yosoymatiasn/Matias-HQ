import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');
const playlist = 'spotify:playlist:37i9dQZF1DX4sWSpwq3LiO';
const customPlaylist = 'spotify:playlist:' + 'Z'.repeat(22);
const customLink = 'https://open.spotify.com/playlist/' + 'Z'.repeat(22);
const modal = (p: Page) => p.locator('#music-settings');
const preset = (p: Page) => modal(p).getByRole('combobox', { name: 'Background playlist' });
const background = (p: Page) => modal(p).locator('[name=background]');
const client = (p: Page) => modal(p).locator('[name=clientId]');
const message = (p: Page) => modal(p).locator('[data-music-settings-message]');
const stored = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem('personal-hq-v1')!));
async function open(p: Page) {
  await p.locator('[data-music-action=expand]').click();
  await p.locator('[data-music-action=settings]').click();
  await expect(modal(p)).toHaveAttribute('data-react-music-settings');
}
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (r) => r.abort());
  await context.addInitScript((f) => {
    if (!localStorage.getItem('personal-hq-v1'))
      localStorage.setItem('personal-hq-v1', JSON.stringify(f));
  }, migrationFixture());
});
test('Music settings list named presets and preserve playlist validation, cancel and save/reload', async ({
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  await expect(preset(page)).toBeFocused();
  await expect(preset(page).locator('option')).toHaveText([
    'Jazz for Study',
    'Peaceful Piano',
    'Deep Focus',
    'Custom playlist',
  ]);
  await expect(background(page)).toBeHidden();
  const before = await stored(page);
  await preset(page).selectOption('custom');
  await expect(background(page)).toBeVisible();
  await expect(background(page)).toHaveValue('');
  await background(page).fill('https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC');
  await modal(page).getByRole('button', { name: 'Save playlist', exact: true }).click();
  await expect(message(page)).toHaveText('Paste a Spotify playlist link for background music.');
  expect(await stored(page)).toEqual(before);
  await background(page).fill(customLink);
  await preset(page).selectOption({ label: 'Deep Focus' });
  await expect(background(page)).toBeHidden();
  await preset(page).selectOption('custom');
  await expect(background(page)).toHaveValue(customLink);
  await modal(page).getByRole('button', { name: 'Close', exact: true }).click();
  expect(await stored(page)).toEqual(before);
  await expect(page.locator('[data-music-action=settings]')).toBeFocused();
  await page.locator('[data-music-action=settings]').click();
  await expect(background(page)).toBeHidden();
  await preset(page).selectOption('custom');
  await background(page).fill(' ' + customLink + ' ');
  await modal(page).getByRole('button', { name: 'Save playlist', exact: true }).click();
  expect((await stored(page)).preferences.music.background).toBe(customPlaylist);
  expect(await page.evaluate('Boolean(spotifySdk||musicDevice)')).toBe(false);
  await page.reload();
  await page.locator('[data-music-action=settings]').click();
  await expect(preset(page)).toHaveValue('custom');
  await expect(background(page)).toHaveValue(customLink);
  await preset(page).selectOption({ label: 'Peaceful Piano' });
  await expect(background(page)).toBeHidden();
  await modal(page).getByRole('button', { name: 'Save playlist', exact: true }).click();
  expect((await stored(page)).preferences.music.background).toBe(playlist);
  await page.reload();
  await page.locator('[data-music-action=settings]').click();
  await expect(preset(page)).toHaveValue(playlist);
  await expect(background(page)).toBeHidden();
});
test('Music settings preserve environment support, redirect copy and clipboard failure copy', async ({
  page,
}) => {
  await page.goto('/areas/creative-practice/tab/work');
  await expect(page).toHaveURL('/areas/creative-practice/tab/work');
  await open(page);
  const supported = await page.evaluate('supportsSpotifySignIn()');
  if (supported) await expect(modal(page).locator('[value=connect]')).toBeEnabled();
  else await expect(modal(page).locator('[value=connect]')).toBeDisabled();
  if (supported) {
    await expect(modal(page).locator('[data-music-redirect]')).toHaveText(
      new URL(page.url()).origin + '/',
    );
    await page.evaluate(
      "Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.copiedRedirect=value}}})",
    );
    await modal(page).getByRole('button', { name: 'Copy', exact: true }).click();
    await expect(message(page)).toHaveText('Redirect URI copied.');
    expect(await page.evaluate('window.copiedRedirect')).toBe(new URL(page.url()).origin + '/');
    await page.evaluate("navigator.clipboard.writeText=async()=>{throw Error('Denied')}");
    await modal(page).getByRole('button', { name: 'Copy', exact: true }).click();
    await expect(message(page)).toHaveText('Select and copy the redirect URI above.');
  } else {
    await expect(modal(page).locator('[data-music-redirect]')).toHaveText(
      'Open HQ at its HTTPS address or on 127.0.0.1 to connect Spotify.',
    );
    await expect(modal(page).locator('[data-copy-music-redirect]')).toHaveAttribute('hidden');
  }
});
test('Music connect validates before writes, sends the current pending selection once and recovers from sign-in failure', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.evaluate(
    "supportsSpotifySignIn=()=>true;window.connectCalls=[];beginSpotifySignIn=(...args)=>{window.connectCalls.push(args);return new Promise((resolve,reject)=>{window.rejectConnect=reject})};musicPending={uri:'spotify:playlist:37i9dQZF1DX4sWSpwq3LiO',label:'Pending selection'}",
  );
  await open(page);
  const before = await stored(page);
  await client(page).fill('wrong');
  await modal(page).locator('[value=connect]').click();
  await expect(message(page)).toHaveText(
    'Enter the Client ID from your Spotify developer dashboard.',
  );
  expect(await stored(page)).toEqual(before);
  await client(page).fill('a'.repeat(32));
  await preset(page).selectOption({ label: 'Peaceful Piano' });
  await modal(page).locator('[value=connect]').click();
  await expect(modal(page).locator('[value=connect]')).toBeDisabled();
  expect(await page.evaluate('window.connectCalls.length')).toBe(1);
  expect(await page.evaluate('window.connectCalls[0]')).toEqual([
    'a'.repeat(32),
    { uri: playlist, label: 'Pending selection' },
  ]);
  expect((await stored(page)).preferences.music.background).toBe(playlist);
  await page.evaluate("window.rejectConnect(Error('Synthetic sign-in failure'))");
  await expect(message(page)).toHaveText('Synthetic sign-in failure');
  await expect(modal(page).locator('[value=connect]')).toBeEnabled();
});
test('Music disconnect preserves the Client ID and workspace, clears only playback sessions and disconnects once', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.evaluate(
    "putSpotifyConnection({clientId:'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',refreshToken:'synthetic'});window.disconnections=0;musicDevice={player:{disconnect:()=>window.disconnections++}};sessionStorage.setItem(musicSessionKey,'synthetic');sessionStorage.setItem(musicBackgroundSessionKey,'synthetic');syncMusicDock()",
  );
  await open(page);
  await expect(modal(page).locator('[data-music-connection]')).toHaveText(
    'Connected in this browser at this HQ address.',
  );
  await expect(modal(page).locator('[value=connect]')).toHaveText('Reconnect Spotify');
  const before = await stored(page);
  await modal(page).getByRole('button', { name: 'Disconnect Spotify', exact: true }).click();
  await expect(modal(page)).not.toBeVisible();
  expect(await page.evaluate('window.disconnections')).toBe(1);
  expect(await stored(page)).toEqual(before);
  expect(await page.evaluate('JSON.parse(localStorage.getItem(spotifyConnectionKey))')).toEqual({
    clientId: 'a'.repeat(32),
  });
  expect(
    await page.evaluate(
      '[sessionStorage.getItem(musicSessionKey),sessionStorage.getItem(musicBackgroundSessionKey)]',
    ),
  ).toEqual([null, null]);
  await expect(page.locator('[data-music-status]')).toHaveText('Spotify disconnected.');
});
test('Music drafts survive cross-tab updates while stale restore saves are rejected and quota edits remain exportable', async ({
  page,
  context,
}) => {
  await page.goto('/#home');
  await open(page);
  await preset(page).selectOption('custom');
  await background(page).fill(customLink);
  const other = await context.newPage();
  await other.goto('/#home');
  await other.evaluate("state.areas[0].name='Other tab';save()");
  await expect.poll(() => page.evaluate('state.areas[0].name')).toBe('Other tab');
  await expect(background(page)).toHaveValue(customLink);
  await page.evaluate("state.restoreId='new';save()");
  await modal(page).getByRole('button', { name: 'Save playlist', exact: true }).click();
  await expect(modal(page)).toBeVisible();
  expect((await stored(page)).preferences.music?.background).not.toBe(customPlaylist);
  await page.keyboard.press('Escape');
  await page.locator('[data-music-action=settings]').click();
  const before = await stored(page);
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'personal-hq-v1') throw Error('Full');
      set.call(this, k, v);
    };
  });
  await preset(page).selectOption('custom');
  await background(page).fill(customLink);
  await modal(page).getByRole('button', { name: 'Save playlist', exact: true }).click();
  expect(await stored(page)).toEqual(before);
  const downloaded = page.waitForEvent('download');
  await page.evaluate(() => window.hqBridge.exportBackup());
  const stream = await (await downloaded).createReadStream();
  let raw = '';
  for await (const chunk of stream!) raw += chunk;
  expect(JSON.parse(raw).data.preferences.music.background).toBe(customPlaylist);
});
for (const width of [1440, 1001, 1000, 390])
  test(`Music settings geometry matches native at ${width}px`, async ({ browser }) => {
    for (const pinned of [true, false]) {
      const runs: any[] = [];
      for (const legacy of [true, false]) {
        const c = await browser.newContext({
          viewport: { width, height: 900 },
          reducedMotion: 'reduce',
        });
        await c.route('https://**', (r) => r.abort());
        const f = migrationFixture();
        f.preferences.sidebar = { pinned, open: pinned };
        await c.addInitScript((f) => localStorage.setItem('personal-hq-v1', JSON.stringify(f)), f);
        const p = await c.newPage();
        await p.goto(`/${legacy ? '?hq-legacy=1' : ''}#home`);
        const states = [];
        for (const connected of [false, true]) {
          if (connected) {
            await p.keyboard.press('Escape');
            await p.evaluate(
              "putSpotifyConnection({clientId:'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',refreshToken:'synthetic'});syncMusicDock()",
            );
          }
          await p.evaluate('openMusicSettings()');
          await expect(preset(p)).toBeFocused();
          if (connected) await preset(p).selectOption('custom');
          else await expect(background(p)).toBeHidden();
          await p.evaluate(
            () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
          );
          states.push(
            await p
              .locator(
                '#music-settings:visible,#music-settings :is(h2,p,label,button,select,input,code):visible',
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
