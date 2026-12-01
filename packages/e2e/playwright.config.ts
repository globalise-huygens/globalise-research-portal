import { defineConfig } from '@playwright/test';

const baseURL = process.env.E2E_URL ?? 'http://localhost:5173';

export default defineConfig({
  testDir: 'src',
  testMatch: '*.e2e.ts',
  expect: {
    timeout: 20_000,
  },
  use: {
    baseURL,
    testIdAttribute: 'data-test',
    actionTimeout: 10_000,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'e2e', testIgnore: 'runHar.e2e.ts' },
    { name: 'replay', testMatch: 'runHar.e2e.ts' },
    {
      name: 'har',
      grep: /@har/,
      use: {
        contextOptions: {
          recordHar: {
            path: 'har/e2e.har',
            urlFilter: `${baseURL}/**`,
            content: 'embed',
          },
        },
      },
    },
  ],
});
