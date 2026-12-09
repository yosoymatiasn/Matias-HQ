import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/production',
  outputDir: '.build/production-results',
  fullyParallel: true,
  retries: 0,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4180', channel: 'chrome', trace: 'retain-on-failure' },
  webServer: {
    command: 'python3 tests/helpers/serve-static.py 4180 --bind 127.0.0.1 --directory dist',
    url: 'http://127.0.0.1:4180',
    reuseExistingServer: false,
  },
});
