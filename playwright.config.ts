import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    channel: 'chrome',
    trace: 'retain-on-failure',
  },
  webServer: {
    command:
      process.env.HQ_TEST_SERVER === 'static'
        ? 'python3 -m http.server 4173 --bind 127.0.0.1 --directory dist'
        : process.env.HQ_TEST_SERVER === 'dev'
          ? 'npm run dev -- --host 127.0.0.1'
          : 'npm run preview -- --host 127.0.0.1',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
  },
});
