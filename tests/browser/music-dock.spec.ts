import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { musicFixture, setupPlayback, album, track } = require('../helpers/music.cjs');
test.beforeEach(async ({ context, page }) => {
  await context.route('https://**', (r) => r.abort());
  await context.addInitScript((f) => {
    if (!localStorage.getItem('personal-hq-v1'))
      localStorage.setItem('personal-hq-v1', JSON.stringify(f));
  }, musicFixture());
  await page.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
});
test('Music dock retains expand/Escape/reload and disconnected play behavior without initializing the SDK', async ({
  page,
}) => {
  await page.goto('/#home');
  await expect(page.locator('#music-dock')).toHaveAttribute('data-react-music-dock');
  await expect(page.locator('#music-details')).not.toBeVisible();
  await page.getByRole('button', { name: 'Show music controls', exact: true }).click();
  await expect(page.locator('#music-details')).toBeVisible();
  await page.reload();
  await expect(page.locator('#music-details')).toBeVisible();
  await page.locator('[data-music-action=expand]').focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('#music-details')).not.toBeVisible();
  await expect(page.locator('[data-music-action=expand]')).toBeFocused();
  await page.locator('[data-music-action=toggle]').click();
  await expect(page.locator('#music-details')).toBeVisible();
  await expect(page.locator('[data-music-status]')).toContainText(
    (await page.evaluate('supportsSpotifySignIn()')) ? 'Connect Spotify' : '127.0.0.1',
  );
  expect(await page.evaluate('Boolean(spotifySdk||musicDevice)')).toBe(false);
});
test('Music transport commands dispatch once, honor restrictions and retain the service through route and board refreshes', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.evaluate(setupPlayback);
  await expect(page.locator('[data-music-title]')).toHaveText('Scene <soundtrack>');
  await expect(page.locator('[data-music-secondary]')).toHaveText('Artist <one>');
  await page.evaluate("window.seekElement=document.querySelector('[data-music-seek]')");
  await page.locator('[data-music-action=toggle]').click();
  await page.locator('[data-music-action=next]').click();
  await page.locator('[data-music-action=previous]').click();
  expect(await page.evaluate('window.musicCalls')).toEqual([['toggle'], ['next'], ['previous']]);
  await page.evaluate(
    'musicPlayback.paused=false;musicPlayback.disallows={pausing:true,skipping_next:true,seeking:true};musicStateTime=performance.now();syncMusicDock()',
  );
  await expect(page.locator('[data-music-action=toggle]')).toBeDisabled();
  await expect(page.locator('[data-music-action=next]')).toBeDisabled();
  await expect(page.locator('[data-music-seek]')).toBeDisabled();
  await page.evaluate("location.hash='#sandbox-example'");
  await expect(page.locator('h1')).toHaveText('Creative practice');
  await page.evaluate('render()');
  expect(
    await page.evaluate(
      "musicDevice===window.originalMusicDevice && document.querySelector('[data-music-seek]')===window.seekElement",
    ),
  ).toBe(true);
});
test('Music seek previews separately, commits native change once, cancels blur and keeps bookmark values', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.evaluate(setupPlayback);
  const seek = page.locator('[data-music-seek]');
  await expect(seek).toHaveValue('60');
  await seek.evaluate((input: HTMLInputElement) => {
    input.value = '90';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('[data-music-elapsed]')).toHaveText('1:30');
  expect(await page.evaluate('window.musicCalls')).toEqual([]);
  await seek.dispatchEvent('change');
  await expect.poll(() => page.evaluate('window.musicCalls')).toEqual([['seek', 90000]]);
  await expect(seek).toHaveValue('90');
  expect(await page.evaluate('state.areas[0].tasks[0].spotifyProgress.position')).toBe(90000);
  await seek.focus();
  await seek.evaluate((input: HTMLInputElement) => {
    input.value = '120';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.locator('[data-music-action=toggle]').focus();
  await expect(seek).toHaveValue('90');
  expect(await page.evaluate('window.musicCalls.length')).toBe(1);
  await seek.focus();
  await seek.press('ArrowRight');
  await expect.poll(() => page.evaluate('window.musicCalls.length')).toBe(2);
  expect(await page.evaluate('window.musicCalls[1]')).toEqual(['seek', 91000]);
});
test('Album resume accepts a relinked track and enables autoplay for its task', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  await page.evaluate(setupPlayback);
  const otherAlbum = 'spotify:album:2v6ANhWhZBUKkg6pJJBs3B';
  const nextTrack = 'spotify:track:0000000000000000000002';
  const lastTrack = 'spotify:track:0000000000000000000003';
  const savedTrack = 'spotify:track:0000000000000000000004';
  await page.evaluate(`
    musicAlbumOrder.clear();
    musicPlayback = undefined;
    musicSelection = undefined;
    state.areas[0].tasks[0].spotifyProgress.track = '${savedTrack}';
    musicDevice.player.pause = async () => window.musicCalls.push(['pause']);
    spotifyConnection = { ...spotifyConnection, accessToken: 'synthetic', expiresAt: Date.now() + 3600000 };
    const albumTracks = new Promise(resolve => { window.resolveAlbumTracks = resolve; });
    window.reportAlbumTrack = (uri, position, paused, context = '${album}') => updateMusicPlayback({
      paused, position, duration: 180000, context: { uri: context },
      track_window: { current_track: { uri, name: 'Album track', album: { uri: '${otherAlbum}' } } },
    });
    window.fetch = async (url, options) => {
      const { pathname } = new URL(url);
      if (pathname.endsWith('/tracks')) {
        window.albumLookupStarted = true;
        return albumTracks;
      }
      if (pathname === '/v1/me/player/play') {
        window.albumStartRequest = JSON.parse(options.body);
        window.reportAlbumTrack('${track}', 30000, false);
        return new Response(null, { status: 204 });
      }
      throw Error('Unexpected test request: ' + pathname);
    };
  `);

  const task = page.locator('[data-music-task="submit"]').first();
  await task.click();
  await expect.poll(() => page.evaluate('window.albumLookupStarted')).toBe(true);
  expect(await page.evaluate('window.albumStartRequest')).toBeUndefined();
  await page.evaluate(`
    window.resolveAlbumTracks(Response.json({
      total: 3, items: [{ uri: '${track}' }, { uri: '${nextTrack}' }, { uri: '${lastTrack}' }],
    }));
  `);
  await expect(task).toHaveAttribute('data-music-playing', '');
  expect(await page.evaluate('window.albumStartRequest')).toEqual({
    context_uri: album,
    offset: { uri: track },
    position_ms: 30000,
  });
  await expect(page.locator('[data-music-task-context]')).toBeVisible();
  expect(await page.evaluate('musicRestore')).toBeUndefined();
  const autoplay = page.getByRole('checkbox', { name: 'Keep playing after this album' });
  await autoplay.check();
  await expect(autoplay).toBeChecked();

  await page.evaluate(`window.reportAlbumTrack('${nextTrack}', 72000, true)`);
  await expect(task).toHaveAccessibleName(/Album track at 1:12/);
  await page.evaluate(`window.reportAlbumTrack('${nextTrack}', 100000, true, '${otherAlbum}')`);
  expect(await page.evaluate('state.areas[0].tasks[0].spotifyProgress')).toMatchObject({
    track: nextTrack,
    position: 72000,
    albumTrack: 2,
    albumTotal: 3,
  });

  await page.evaluate(`
    window.reportAlbumTrack('${lastTrack}', 179500, false);
    window.reportAlbumTrack('${savedTrack}', 100, false, '${otherAlbum}');
  `);
  await expect(task).toHaveAccessibleName(/^Replay /);
  expect(await page.evaluate('state.areas[0].tasks[0].spotifyProgress.finished')).toBe(true);
  expect(await page.evaluate('musicPlayback.track_window.current_track.uri')).toBe(savedTrack);
  expect(await page.evaluate('window.musicCalls')).toEqual([]);
});
test('Music task source/notes, autoplay and Favorites retain their shared workspace and session behavior', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.evaluate(setupPlayback);
  await expect(page.locator('[data-music-album-track]')).toHaveText('Track 1 of 3');
  await page.locator('[data-music-autoplay]').check();
  expect(await page.evaluate('musicAutoplaySelection===musicSelection')).toBe(true);
  expect(await page.evaluate('JSON.parse(sessionStorage.getItem(musicSessionKey)).autoplay')).toBe(
    true,
  );
  await page.locator('[data-music-action=favorite]').click();
  await expect(page.locator('[data-music-action=favorite]')).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await page.locator('#toast-undo').click();
  await expect(page.locator('[data-music-action=favorite]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.locator('[data-music-action=notes]').click();
  await expect(page.locator('#task-notes')).toBeVisible();
  await page.locator('[data-task-notes-input]').fill('Listening note');
  await page.keyboard.press('Escape');
  expect(await page.evaluate('state.areas[0].tasks[0].notes')).toBe('Listening note');
  await page.locator('[data-music-action=task-source]').click();
  await expect(page).toHaveURL(/#\/areas\/creative-practice/);
  await expect(page.locator('#main [data-reorder-item=submit]').first()).toBeFocused();
  expect(await page.evaluate('musicDevice===window.originalMusicDevice')).toBe(true);
});
test('Music artwork failure stays hidden across ticks; pending playback and saved resume labels match the original rules', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.evaluate(setupPlayback);
  await page.evaluate(
    "musicPlayback.track_window.current_track.album.images=[{url:'https://example.org/missing-artwork.jpg'}];syncMusicDock()",
  );
  await expect(page.locator('[data-music-artwork]')).toBeHidden();
  await page.evaluate('syncMusicDock()');
  await expect(page.locator('[data-music-artwork]')).toBeHidden();
  await page.evaluate(
    `musicPlayback=undefined;musicResume={bookmark:{track:'${track}',title:'Saved title',position:30000,duration:180000,albumTrack:1,albumTotal:3}};syncMusicDock()`,
  );
  await expect(page.locator('[data-music-action=toggle]')).toHaveAttribute(
    'aria-label',
    'Resume music',
  );
  await expect(page.locator('[data-music-secondary]')).toHaveText('Resume at 0:30');
  await expect(page.locator('[data-music-seek]')).toBeDisabled();
  await page.evaluate(
    `musicPending={uri:'${album}',label:'Pending <album>'};musicStatus('Connect to continue')`,
  );
  await expect(page.locator('[data-music-title]')).toHaveText('Pending <album>');
  await expect(page.locator('[data-music-progress]')).not.toBeVisible();
  await expect(page.locator('[data-music-task-context]')).not.toBeVisible();
  await expect(page.locator('[data-music-link]')).toHaveAttribute(
    'href',
    'https://open.spotify.com/album/4LH4d3cOWNNsVw41Gqt2kv',
  );
});
test('Music Sandbox controls keep the saved workspace and dock preference isolated', async ({
  page,
}) => {
  await page.goto('/#home');
  const before = await page.evaluate("localStorage.getItem('personal-hq-v1')");
  await page.goto('/?sandbox-preview=spotify');
  await page.evaluate(setupPlayback);
  await page.locator('[data-music-action=favorite]').click();
  await page.locator('[data-music-action=expand]').click();
  expect(await page.evaluate("localStorage.getItem('personal-hq-v1')")).toBe(before);
  expect(await page.evaluate('sessionStorage.getItem(musicDockOpenKey)')).toBeNull();
});
for (const width of [1440, 1001, 1000, 390])
  test(`Music dock geometry matches native at ${width}px`, async ({ browser }) => {
    for (const pinned of [true, false]) {
      const runs: any[] = [];
      for (const legacy of [true, false]) {
        const c = await browser.newContext({
          viewport: { width, height: 900 },
          reducedMotion: 'reduce',
        });
        await c.route('https://**', (r) => r.abort());
        const f = musicFixture();
        f.preferences.sidebar = { pinned, open: pinned };
        await c.addInitScript((f) => localStorage.setItem('personal-hq-v1', JSON.stringify(f)), f);
        const p = await c.newPage();
        await p.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
        await p.goto(`/${legacy ? '?hq-legacy=1' : ''}#home`);
        const states = [];
        for (const mode of ['idle', 'expanded', 'playback', 'status', 'collapsed']) {
          if (mode === 'expanded') await p.locator('[data-music-action=expand]').click();
          if (mode === 'playback') await p.evaluate(setupPlayback);
          if (mode === 'status')
            await p.evaluate("musicStatus('A connection message to check the dock layout.')");
          if (mode === 'collapsed') await p.evaluate('showMusicDock(false)');
          await p.evaluate(
            () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
          );
          states.push(
            await p
              .locator(
                '#music-dock:visible,#music-dock :is(button,input,p,a,strong,small,time):visible',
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

test('concurrent Spotify connection requests share one player across page refreshes', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.evaluate(`
    window.playerCounts = { created: 0, connected: 0, disconnected: 0 };
    window.Spotify = { Player: class {
      listeners = {};
      constructor() { window.playerCounts.created++; }
      addListener(name, callback) { this.listeners[name] = callback; }
      connect() { window.playerCounts.connected++; queueMicrotask(() => this.listeners.ready({device_id:'synthetic-player'})); return Promise.resolve(true); }
      disconnect() { window.playerCounts.disconnected++; }
    }};
    spotifyConnection = { refreshToken: 'synthetic-refresh', accessToken: 'synthetic-access', expiresAt: Date.now() + 3600000 };
    window.connectionResults = Promise.all([connectMusicPlayer(), connectMusicPlayer()]).then(([a,b]) => {
      window.connectedDevice = a;
      return a === b && a.id === 'synthetic-player';
    });
  `);
  expect(await page.evaluate('window.connectionResults')).toBe(true);
  for (const route of ['sandbox-example', 'around-nyc', 'home']) {
    await page.evaluate((route) => {
      location.hash = route;
    }, route);
    await expect(page.locator('#main[data-react-page]')).toHaveCount(1);
    await page.evaluate('render()');
    expect(await page.evaluate('musicDevice === window.connectedDevice')).toBe(true);
  }
  expect(await page.evaluate('window.playerCounts')).toEqual({
    created: 1,
    connected: 1,
    disconnected: 0,
  });
  await page.evaluate('disconnectMusicPlayer()');
  expect(await page.evaluate('window.playerCounts.disconnected')).toBe(1);
});

test('a disconnected pending Spotify request cannot create a late player', async ({ page }) => {
  await page.goto('/#home');
  await page.evaluate(`
    window.createdPlayers = 0;
    window.Spotify = { Player: class { constructor() { window.createdPlayers++; } } };
    spotifyAccessToken = () => new Promise(resolve => { window.resolveSyntheticToken = resolve; });
    window.pendingConnection = connectMusicPlayer().then(() => 'connected', error => error.message);
    void 0;
  `);
  await expect.poll(() => page.evaluate('typeof window.resolveSyntheticToken')).toBe('function');
  await page.evaluate("disconnectMusicPlayer();window.resolveSyntheticToken('synthetic-token')");
  expect(await page.evaluate('window.pendingConnection')).toBe('Spotify connection changed.');
  expect(await page.evaluate('window.createdPlayers')).toBe(0);
  expect(await page.evaluate('musicDevice === undefined')).toBe(true);
});
