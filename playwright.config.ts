import { defineConfig } from '@playwright/test';

const port = Number(process.env.HQ_TEST_PORT ?? 4173);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error('HQ_TEST_PORT must be an integer from 1 to 65535.');
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL,
    channel: 'chrome',
    trace: 'retain-on-failure',
  },
  webServer: {
    command:
      process.env.HQ_TEST_SERVER === 'static'
        ? `python3 tests/helpers/serve-static.py ${port} --bind 127.0.0.1 --directory .build/browser`
        : process.env.HQ_TEST_SERVER === 'dev'
          ? `npm run dev -- --mode test --host 127.0.0.1 --port ${port}`
          : `npm run preview -- --outDir .build/browser --host 127.0.0.1 --port ${port}`,
    url: baseURL,
    reuseExistingServer: false,
  },
});
