import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const album = 'spotify:album:4LH4d3cOWNNsVw41Gqt2kv';
const track = 'spotify:track:0000000000000000000001';
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const source = (page: Page) =>
  page
    .locator('[data-react-header][data-owner="sandbox-example"][data-card="tasks"]')
    .locator('..')
    .locator('[data-id="submit"][data-task-row]');
test.use({ timezoneId: 'America/New_York' });
test.beforeEach(async ({ context, page }) => {
  await context.route('https://**', (route) => route.abort());
  await page.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
  const fixture = migrationFixture();
  Object.assign(fixture.areas[0].tasks[0], {
    dueDate: '2026-12-02',
    spotify: album,
    spotifyProgress: {
      track,
      position: 30000,
      duration: 180000,
      title: 'Scene soundtrack',
      albumTrack: 1,
      albumTotal: 3,
    },
  });
  fixture.areas[0].routine.forEach((step: any) => {
    step.readingRotation = { areaId: 'sandbox-example', cardId: 'reading' };
  });
  fixture.areas[0].tasks.push({
    id: 'future',
    text: 'Thursday action',
    schedule: { repeat: 'weekly', days: [4] },
    taskKey: 'future-key',
  });
  fixture.areas[0].cards.push({
    id: 'row-demo',
    type: 'tasks',
    title: 'Row ordering',
    tabId: 'work',
    items: [
      { id: 'a', text: 'First action' },
      { id: 'b', text: 'Second action' },
      { id: 'c', text: 'Third action' },
    ],
  });
  await context.addInitScript(
    ({ key, fixture }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { key, fixture },
  );
});

test('source and Upcoming rows compose controls once and retain dates, links and future omissions', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const row = source(page);
  await expect(row).toHaveAttribute('data-react-action-row', '');
  await expect(row.locator('[data-react-action-text]')).toHaveCount(1);
  await expect(row.locator('[data-react-completion]')).toHaveCount(1);
  await expect(row.locator('[data-react-action-buttons]')).toHaveCount(1);
  await expect(row.getByRole('link', { name: 'Submission instructions' })).toHaveAttribute(
    'rel',
    'noopener noreferrer',
  );
  const trigger = row.locator('[data-task-date-trigger]');
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  const upcoming = page.locator('.upcoming-task-list [data-task-row][data-id="submit"]');
  await expect(upcoming).toHaveAttribute('data-react-action-row', '');
  await expect(
    upcoming.getByRole('link', { name: 'Creative practice', exact: true }),
  ).toHaveAttribute('href', '#/areas/creative-practice/tab/work');
  await expect(upcoming.locator('[data-task-listening-progress]')).toHaveClass(
    /task-listening-compact/,
  );
  const future = page.locator('.upcoming-task-list [data-task-row][data-id="future"]');
  await expect(future).toHaveAttribute('data-react-action-row', '');
  await expect(future.getByRole('checkbox')).toHaveCount(0);
  await expect(future.locator('[data-focus-task]')).toHaveCount(0);
  await future.locator('[data-inline-task-details]').focus();
  await future.locator('[data-inline-task-details]').press('Enter');
  await expect(page.locator('[name="taskText"]')).toHaveValue('Thursday action');
});

test('music updates preserve a text draft and keep shared playback commands single', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const row = source(page);
  await expect(row.locator('[data-listening-track]')).toHaveText('Track 1 of 3 · Scene soundtrack');
  await row.locator('[data-task-field="text"] button').click();
  const draft = row.locator('[data-task-field="text"] textarea');
  await draft.fill('Typing during playback');
  await page.evaluate(
    `musicSelection={taskId:'submit',uri:'${album}'};musicPlayback={paused:false,position:60000,duration:180000,context:{uri:'${album}'},track_window:{current_track:{uri:'${track}',name:'Scene soundtrack',album:{uri:'${album}'}}}};musicStateTime=performance.now();syncPlayingTaskButtons();`,
  );
  await expect(row.locator('[data-music-task]')).toHaveText('Pause');
  expect(
    await row.locator('progress').evaluate((node: HTMLProgressElement) => node.value),
  ).toBeGreaterThanOrEqual(60000);
  await expect(draft).toBeFocused();
  await expect(draft).toHaveValue('Typing during playback');
  await draft.press('Escape');
  await page.evaluate(
    `musicPlayback.paused=true;syncPlayingTaskButtons();musicCommand=async(...args)=>{window.testMusicCalls=(window.testMusicCalls??[]).concat([args]);};`,
  );
  await row.locator('[data-music-task]').click();
  expect(await page.evaluate('window.testMusicCalls')).toEqual([
    ['play', album, 'Review the self-tape and send the strongest take', 'submit'],
  ]);
  await page.evaluate(
    `musicSelection=undefined;musicPlayback=undefined;writeMusicTaskBookmark(state.areas[0].tasks[0],{finished:true});`,
  );
  await expect(row.locator('[data-music-task]')).toHaveText('Replay');
  await expect(row.locator('[data-listening-track]')).toHaveText('Album finished');
  await expect(row.locator('progress')).toBeHidden();
});

test('routine Reading links retain document selection, completion and external-link behavior', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const rows = page.locator('[data-task-row="routine"]');
  const first = rows.first();
  await expect(first).toHaveAttribute('data-react-action-row', '');
  await first.locator('[data-routine-reading]').click();
  await expect(page.locator('.reading-document-text')).toContainText('Read once without stopping.');
  expect((await stored(page)).areas[0].routine[0].routineReadingPick.date).toBe('2026-12-02');
  await page.locator('#cancel').click();
  await first.getByRole('checkbox').check();
  const next = rows.nth(1).locator('[data-routine-reading]');
  await expect(next).toHaveJSProperty('tagName', 'A');
  await expect(next).toHaveAttribute('target', '_blank');
  await expect(next).toHaveAttribute('rel', 'noopener noreferrer');
  const data = await stored(page);
  expect(
    data.areas[0].cards.find((c: any) => c.id === 'reading').items.filter((i: any) => i.read),
  ).toHaveLength(1);
  await page.reload();
  await expect(first.getByRole('checkbox')).toBeChecked();
});

test('action row drag keeps ordering, cancellation and inline editing distinct', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const card = page.locator('[data-react-header][data-card="row-demo"]').locator('..');
  const rows = card.locator('[data-task-row]');
  async function begin() {
    await rows.nth(1).scrollIntoViewIfNeeded();
    const a = (await rows.nth(0).locator('.task-row-title').boundingBox())!;
    const b = (await rows.nth(1).boundingBox())!;
    await page.mouse.move(a.x + 10, a.y + a.height / 2);
    await page.mouse.down();
    await expect(rows.nth(0)).toHaveClass(/reorder-dragging/);
    await page.mouse.move(b.x + 50, b.y + b.height * 0.8, { steps: 5 });
    await expect(rows.nth(1)).toHaveAttribute('data-reorder-drop');
  }
  await begin();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(
    (await stored(page)).areas[0].cards
      .find((c: any) => c.id === 'row-demo')
      .items.map((i: any) => i.id),
  ).toEqual(['a', 'b', 'c']);
  await begin();
  await page.mouse.up();
  expect(
    (await stored(page)).areas[0].cards
      .find((c: any) => c.id === 'row-demo')
      .items.map((i: any) => i.id),
  ).toEqual(['b', 'a', 'c']);
  await expect(card.locator('textarea:visible')).toHaveCount(0);
  await page.reload();
  await expect(rows.first()).toHaveAttribute('data-id', 'b');
  await rows.first().locator('.task-row-title').click();
  await expect(rows.first().locator('textarea:visible')).toBeFocused();
});

test('non-inline reminder rows retain details opening and shared note updates', async ({
  page,
}) => {
  await page.goto('/#relationships/person/sample-person');
  const row = page.locator('[data-task-row]').first();
  await expect(row).toHaveAttribute('data-react-action-row', '');
  await expect(row.locator('[data-react-action-text]')).toHaveCount(0);
  await row.locator('.task-row-title').click();
  await expect(page.locator('#fields')).toHaveAttribute('data-react-action-details', '');
  await page.keyboard.press('Escape');
  await page.evaluate('openTaskNotes(()=>personTaskLists(state)[0].items[0]);');
  await page.locator('[data-task-notes-input]').fill('Shared reminder note');
  await page.keyboard.press('Escape');
  await expect(row.locator('.task-note-preview')).toHaveText('Shared reminder note');
  await page.reload();
  await expect(row.locator('.task-note-preview')).toHaveText('Shared reminder note');
});
