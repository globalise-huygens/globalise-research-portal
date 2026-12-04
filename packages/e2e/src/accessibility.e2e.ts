import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { chromium, expect, test as it } from '@playwright/test';
import { facet } from './searchPage.ts';

const describe = it.describe;

// Lighthouse is run as the command line tool that it is, at a fixed version, so that it is no
// dependency of the repo; pnpm keeps it after the first run (DECISIONS.md, task 12)
const lighthouse = 'lighthouse@12.8.2';

type Audit = { id: string; score: number | null; title: string };
type Report = { categories: { accessibility: { score: number } }; audits: Record<string, Audit> };

// Audits the page as Lighthouse does it for a desktop or for a phone, in the browser of Playwright
async function audit(url: string, screen: 'desktop' | 'phone'): Promise<Report> {
  const { stdout } = await promisify(execFile)('pnpm', [
    'dlx', lighthouse, url, '--only-categories=accessibility', '--output=json', '--quiet',
    '--chrome-flags=--headless=new', ...(screen === 'desktop' ? ['--preset=desktop'] : []),
  ], { env: { ...process.env, CHROME_PATH: chromium.executablePath() }, maxBuffer: 64 * 1024 * 1024 });
  return JSON.parse(stdout) as Report;
}

// The audits that the page fails, for the message of a test that fails
const toFailures = ({ audits }: Report) => Object.values(audits).filter(({ score }) => score !== null && score < 1)
  .map(({ id, title }) => `${id}: ${title}`).join('\n');

// The search page is usable with a screen reader and the keyboard (task 12)
describe('accessibility', () => {
  for (const screen of ['desktop', 'phone'] as const) {
    it(`has a Lighthouse accessibility score of 90 or more on /search?q=batavia, on a ${screen}`, async ({ baseURL }) => {
      it.setTimeout(180_000);

      const report = await audit(`${baseURL}/search?q=batavia`, screen);

      expect(report.categories.accessibility.score * 100, toFailures(report)).toBeGreaterThanOrEqual(90);
    });
  }

  it('names every bar of the date histogram by its years and its number of results', async ({ page }) => {
    await page.goto('/search?q=batavia');

    const bars = facet(page, 'Date').locator('svg').getByRole('button');
    await expect(bars.first()).toBeVisible();
    for (const name of await bars.evaluateAll((all) => all.map((bar) => bar.getAttribute('aria-label')))) {
      expect(name).toMatch(/^\d{4}–\d{4}: [\d,]+ results?$/);
    }
  });
});
