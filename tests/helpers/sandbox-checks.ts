import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('./fixtures.cjs');

/** Run against both instrumented builds and plain Python-served production output. */
export function sandboxChecks() {
  test.beforeEach(async ({ context }) => {
    await context.route('https://**', (route) => route.abort());
    await context.addInitScript((fixture) => {
      if (window.top !== window || location.protocol === 'about:') return;
      if (!localStorage.getItem('personal-hq-v1'))
        localStorage.setItem('personal-hq-v1', JSON.stringify(fixture));
    }, migrationFixture());
  });
  test('actual Sandbox frames render React and isolate edits from each other and saved data', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/#sandbox');
    const frames = page.locator('[data-sandbox-frame]');
    await expect(frames).toHaveCount(2);
    const first = page.frameLocator('[data-sandbox-frame]').first();
    const second = page.frameLocator('[data-sandbox-frame]').nth(1);
    await expect(first.locator('[data-react-task-body]')).toHaveCount(1);
    await expect(second.locator('[data-react-task-body]')).toHaveCount(1);
    await expect(frames.first()).toHaveAttribute('sandbox', 'allow-scripts allow-forms');
    const saved = await page.evaluate("localStorage.getItem('personal-hq-v1')");
    const isolation = await first.locator('body').evaluate(() => {
      const denied = (read: () => unknown) => {
        try {
          read();
          return false;
        } catch (error) {
          return error instanceof DOMException && error.name === 'SecurityError';
        }
      };
      return [denied(() => window.localStorage), denied(() => window.parent.localStorage)];
    });
    expect(isolation).toEqual([true, true]);
    await first.locator('form[data-add] input').fill('Only this sample');
    await first.locator('form[data-add] input').press('Enter');
    await expect(
      first.getByRole('button', { name: 'Edit title of Only this sample', exact: true }),
    ).toBeVisible();
    await expect(
      second.getByRole('button', { name: 'Edit title of Only this sample', exact: true }),
    ).toHaveCount(0);
    expect(await page.evaluate("localStorage.getItem('personal-hq-v1')")).toBe(saved);
    await page
      .locator('[data-sandbox-column]')
      .first()
      .locator('[data-sandbox-action=reset]')
      .click();
    await expect(first.locator('[data-react-task-body]')).toHaveCount(1);
    await expect(
      first.getByRole('button', { name: 'Edit title of Only this sample', exact: true }),
    ).toHaveCount(0);
    expect(errors).toEqual([]);
  });
  test('Sandbox frame width, appearance, duplication and removal preserve independent previews', async ({
    page,
  }) => {
    await page.goto('/#sandbox');
    const first = page.frameLocator('[data-sandbox-frame]').first();
    await expect(first.locator('[data-react-task-body]')).toHaveCount(1);
    const original = await page.locator('[data-sandbox-frame]').first().elementHandle();
    await page
      .locator('[data-sandbox-column]')
      .first()
      .locator('[data-sandbox-preset]')
      .selectOption('390');
    await expect.poll(() => first.locator('body').evaluate(() => window.innerWidth)).toBe(390);
    await page.locator('[data-sandbox-theme=mode]').selectOption('dark');
    await expect(first.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await original!.evaluate((frame) => frame.isConnected)).toBe(true);
    await page
      .locator('[data-sandbox-column]')
      .first()
      .locator('[data-sandbox-action=duplicate]')
      .click();
    await expect(page.locator('[data-sandbox-frame]')).toHaveCount(3);
    await expect(
      page.frameLocator('[data-sandbox-frame]').nth(2).locator('[data-react-task-body]'),
    ).toHaveCount(1);
    await page
      .locator('[data-sandbox-column]')
      .last()
      .locator('[data-sandbox-action=remove]')
      .click();
    await expect(page.locator('[data-sandbox-frame]')).toHaveCount(2);
    expect(await original!.evaluate((frame) => frame.isConnected)).toBe(true);
  });
  test('every Sandbox catalog entry boots inside an opaque frame without changing saved data', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/#sandbox');
    const column = page.locator('[data-sandbox-column]').first();
    const picker = column.locator('[data-sandbox-sample]');
    const samples = await picker.locator('option').evaluateAll((options) =>
      options.map((option) => ({
        id: (option as HTMLOptionElement).value,
        group: (option.parentElement as HTMLOptGroupElement).label,
      })),
    );
    const before = await page.evaluate("localStorage.getItem('personal-hq-v1')");
    for (const sample of samples) {
      await picker.selectOption(sample.id);
      const frame = page.frameLocator('[data-sandbox-frame]').first();
      await expect(frame.locator('html'), sample.id).toHaveAttribute(
        'data-sandbox-preview',
        sample.group.toLowerCase(),
      );
      await expect(frame.locator('#sidebar'), sample.id).toHaveAttribute('data-react-sidebar');
      // A functioning React frame can still be unstyled if its library build drops CSS.
      await expect(frame.locator('body'), sample.id).toHaveCSS('font-size', '14px');
      await expect(frame.locator('body'), sample.id).toHaveCSS('margin-top', '0px');
      await expect(frame.locator('body'), sample.id).not.toHaveCSS(
        'background-color',
        'rgba(0, 0, 0, 0)',
      );
      await expect(frame.locator('button').first(), sample.id).toHaveCSS(
        'box-sizing',
        'border-box',
      );

      if (sample.group === 'Dialogs')
        await expect(frame.locator('dialog[open]'), sample.id).toHaveCount(1);
      else if (sample.id === 'spotify') await expect(frame.locator('#music-dock')).toBeVisible();
      else await expect(frame.locator('#main'), sample.id).not.toBeEmpty();
    }
    expect(await page.evaluate("localStorage.getItem('personal-hq-v1')")).toBe(before);
    expect(errors).toEqual([]);
  });
}
