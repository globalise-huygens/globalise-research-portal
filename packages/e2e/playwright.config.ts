import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

const baseURL = process.env.E2E_URL ?? 'http://localhost:5173';
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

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
  // Start the app unless it already runs, e.g. with `pnpm start`.
  // Snippets and viewer highlights need the offset database (ARCHITECTURE.md):
  webServer: {
    command: `pnpm --filter @globalise/app dev --port ${new URL(baseURL).port} --strictPort`,
    url: baseURL,
    env: {
      GLOBALISE_DB: process.env.GLOBALISE_DB ?? `${repoRoot}data/globalise.db`,
      GLOBALISE_CONTENT: `${repoRoot}packages/app/dist/content`,
    },
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
