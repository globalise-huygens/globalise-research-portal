import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';
import { baselineUrl, vibeUrl } from './urls.ts';

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));

// Snippets and viewer highlights need the offset database (see README.md):
const env = {
  GLOBALISE_DB: process.env.GLOBALISE_DB ?? `${repoRoot}data/globalise.db`,
  GLOBALISE_CONTENT: `${repoRoot}packages/app/dist/content`,
};

export default defineConfig({
  testDir: '.',
  testMatch: '*.e2e.ts',
  expect: {
    timeout: 20_000,
  },
  use: {
    baseURL: vibeUrl,
    testIdAttribute: 'data-test',
    actionTimeout: 10_000,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  // Start the vibe search and the current search to compare it with, unless they already run.
  // Their ports differ from the port of `pnpm start`, so a server found running is one of these:
  webServer: [
    toDevServer(vibeUrl, { ...env, VITE_SEARCH_VIBE: 'true' }),
    toDevServer(baselineUrl, { ...env, VITE_SEARCH_VIBE: 'false' }),
  ],
});

function toDevServer(url: string, env: Record<string, string>) {
  return {
    command: `pnpm --filter @globalise/app dev --port ${new URL(url).port} --strictPort`,
    url,
    env,
    reuseExistingServer: true,
    timeout: 60_000,
  };
}
