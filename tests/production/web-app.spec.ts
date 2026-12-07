import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('the Home Screen launcher opens the Dashboard and serves its icons', async ({ page }) => {
  await page.context().route('https://**', (route) => route.abort());
  await page.goto('/#history');
  const manifestLink = page.locator('link[rel="manifest"]');
  const manifestUrl = new URL((await manifestLink.getAttribute('href'))!, page.url());
  const response = await page.request.get(manifestUrl.href);
  expect(response.ok()).toBe(true);
  expect(response.headers()['content-type']).toMatch(/application\/(manifest\+json|json)/);
  const manifest = await response.json();
  expect(manifest).toMatchObject({ name: 'Personal HQ', display: 'standalone' });

  const scope = new URL(manifest.scope, manifestUrl);
  const start = new URL(manifest.start_url, manifestUrl);
  expect(scope.origin).toBe(new URL(page.url()).origin);
  expect(start.href).toBe(scope.href);
  expect(start.hash).toBe('');

  const iconSizes = await page.evaluate(
    async ({ manifest, manifestUrl }) => {
      const appleIcon = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')!;
      const sources = [...manifest.icons.map(({ src }: { src: string }) => src), appleIcon.href];
      return Promise.all(
        sources.map(async (src) => {
          const icon = new Image();
          icon.src = new URL(src, manifestUrl).href;
          await icon.decode();
          return [icon.naturalWidth, icon.naturalHeight];
        }),
      );
    },
    { manifest, manifestUrl: manifestUrl.href },
  );
  expect(iconSizes).toEqual([
    [192, 192],
    [512, 512],
    [180, 180],
  ]);

  await page.goto(start.href);
  await expect(page.locator('[data-react-dashboard-header]')).toBeVisible();

  await page.goto(new URL('sandbox.html', scope).href);
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(0);
});
