import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');

test.beforeEach(async ({ context }) => {
  await context.route('https://**', (route) => route.abort());
  await context.addInitScript((fixture) => {
    if (window.top !== window) return;
    localStorage.setItem('personal-hq-v1', JSON.stringify(fixture));
  }, migrationFixture());
});

test('page cycles do not accumulate global listeners or workspace subscriptions', async ({
  page,
  context,
}) => {
  await context.addInitScript(() => {
    if (window.top !== window) return;
    const active = new Map<EventTarget, Map<string, Set<unknown>>>();
    const add = EventTarget.prototype.addEventListener;
    const remove = EventTarget.prototype.removeEventListener;
    const key = (type: string, options?: boolean | AddEventListenerOptions) =>
      type + ':' + (typeof options === 'boolean' ? options : Boolean(options?.capture));
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      if (
        (this === window || this === document) &&
        !(typeof options === 'object' && (options.once || options.signal))
      ) {
        if (!active.has(this)) active.set(this, new Map());
        const entries = active.get(this)!;
        const name = key(type, options);
        if (!entries.has(name)) entries.set(name, new Set());
        entries.get(name)!.add(listener);
      }
      add.call(this, type, listener, options);
    };
    EventTarget.prototype.removeEventListener = function (type, listener, options) {
      active.get(this)?.get(key(type, options))?.delete(listener);
      remove.call(this, type, listener, options);
    };
    Object.assign(window, {
      lifecycleListeners: () =>
        [...active]
          .flatMap(([target, entries]) =>
            [...entries]
              .filter(([, values]) => values.size)
              .map(([name, values]) => [
                target === window ? 'window' : 'document',
                name,
                values.size,
              ]),
          )
          .sort(),
    });
  });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#sandbox-example');
  await page.evaluate(() => {
    const bridge = window.hqBridge;
    const original = bridge.subscribe;
    let active = 0;
    bridge.subscribe = (listener) => {
      active++;
      const detach = original(listener);
      return () => {
        active--;
        detach();
      };
    };
    Object.assign(window, { lifecycleSubscriptions: () => active });
  });
  const cycle = async () => {
    for (const [route, title] of [
      ['around-nyc', 'Around Town'],
      ['sandbox', 'Sandbox'],
      ['sandbox-example', 'Creative practice'],
    ]) {
      await page.evaluate((route) => {
        location.hash = route;
      }, route);
      await expect(page).toHaveTitle(title + ' · Personal HQ');
    }
    await page.evaluate('render()');
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
  };
  await cycle();
  const baseline = await page.evaluate(
    '({listeners:lifecycleListeners(), subscriptions:lifecycleSubscriptions()})',
  );
  for (let index = 0; index < 5; index++) await cycle();
  expect(
    await page.evaluate(
      '({listeners:lifecycleListeners(), subscriptions:lifecycleSubscriptions()})',
    ),
  ).toEqual(baseline);
  expect(errors).toEqual([]);
});

test('explicit full refresh retains the established Add draft reset while ordinary note updates retain it', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const add = page.locator('[data-task-body] .add input').first();
  await add.fill('Unsubmitted task');
  const note = page.getByRole('textbox', { name: 'Rehearsal notes', exact: true });
  await note.fill('An unrelated saved note');
  await expect(add).toHaveValue('Unsubmitted task');
  await page.evaluate('render()');
  await expect(add).toHaveValue('');
  await expect(note).toHaveValue('An unrelated saved note');
});

test('ordinary full renders reconcile existing board elements and reset stale workspace UI', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const input = page.locator('[data-task-body] .add input').first();
  const element = await input.elementHandle();
  await input.fill('Reset on full refresh');
  for (let index = 0; index < 3; index++) {
    await page.evaluate('render()');
    expect(await element!.evaluate((node) => node.isConnected)).toBe(true);
  }
  await expect(input).toHaveValue('');
  await page.evaluate("state.restoreId = 'restored-for-lifecycle-test'; render()");
  expect(await element!.evaluate((node) => node.isConnected)).toBe(false);
  await expect(input).toHaveValue('');
});
