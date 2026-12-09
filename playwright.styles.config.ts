import { defineConfig } from '@playwright/test';
const reference = process.env.HQ_STYLE_REFERENCE === '1';
if (!reference && process.argv.some((arg) => arg === '-u' || arg.startsWith('--update-snapshots')))
  throw new Error('Style references may only be recorded from the frozen v50 artifact.');
export default defineConfig({
  testDir: './tests/styles',
  outputDir: '.build/style-results',
  fullyParallel: true,
  workers: 3,
  retries: 0,
  updateSnapshots: reference ? 'missing' : 'none',
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4185',
    channel: 'chrome',
    timezoneId: 'America/New_York',
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `python3 tests/helpers/serve-static.py 4185 --bind 127.0.0.1 --directory ${reference ? '.migration/v50/dist' : 'dist'}`,
    url: 'http://127.0.0.1:4185',
    reuseExistingServer: false,
  },
});
