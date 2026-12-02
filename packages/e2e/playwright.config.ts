import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'src',
  testMatch: '*.e2e.ts',
  expect: {
    timeout: 20_000,
  },
  use: {
    baseURL: process.env.E2E_URL ?? 'http://localhost:5173',
    testIdAttribute: 'data-test',
    actionTimeout: 10_000,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
});
