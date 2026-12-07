import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { chromium, expect, test as it } from '@playwright/test';
import { facet, resultRange, resultTab, search, selectedFilters, suggestionList, typeForSuggestions } from './searchPage.ts';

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

  it('has a main part with a heading, and the filters as a part with a name', async ({ page }) => {
    await page.goto('/search?q=batavia');

    await expect(page.getByRole('main').getByRole('heading', { level: 1, name: 'Search the archives' })).toBeAttached();
    await expect(page.getByRole('main').getByRole('region', { name: 'Filter documents', exact: true })).toBeVisible();
  });

  it('says to a screen reader how many results a search has, that it has none, and why a tab is not searched', async ({ page }) => {
    // One status that is on the page before the search is done and gets its text then: a screen
    // reader says a text that changes, not what comes onto the page with its text
    const status = page.getByTestId('results-status');
    await page.goto('/search');
    await expect(status).toHaveRole('status');

    // What the line above the list says, once the search is done
    await search(page, 'batavia');
    await expect(resultRange(page)).toContainText('the first 10,000');
    await expect.poll(async () => (await resultRange(page).innerText()).startsWith(await status.innerText())).toBe(true);
    await expect(status).toHaveText(/^1–10 of [\d,]+ documents$/);

    // In quotes: without spelling variants, which find something for every word
    await search(page, '"xyzzyplugh"');
    await expect(status).toHaveText('No documents found.');

    await search(page, 'year:1700');
    await resultTab(page, 'Concepts').click();
    await expect(status).toHaveText(await page.getByTestId('not-searched').innerText());

    // Another page of the same search
    await resultTab(page, 'Documents').click();
    await search(page, 'batavia');
    await page.getByRole('navigation', { name: 'Pages of results' }).getByRole('button', { name: /Next/ }).click();
    await expect(status).toHaveText(/^11–20 of [\d,]+ documents$/);
  });

  it('names the two ends of the date slider and the button of a chip by what they are', async ({ page }) => {
    await page.goto('/search?q=batavia&date=1700:1710');

    await expect(facet(page, 'Date').getByRole('slider', { name: 'From year' })).toHaveAttribute('aria-valuetext', '1700');
    await expect(facet(page, 'Date').getByRole('slider', { name: 'To year' })).toHaveAttribute('aria-valuetext', '1710');
    await expect(selectedFilters(page).getByRole('button', { name: 'Remove the filter Date: 1700–1710' })).toBeVisible();
  });

  // Lighthouse sees the page as it loads, not the list of suggestions
  it('has enough contrast for every text of the list of suggestions (4.5 to 1)', async ({ page }) => {
    await page.goto('/search');
    await typeForSuggestions(page, 'profession:koop');
    await expect(suggestionList(page).getByRole('option').nth(3)).toBeVisible();
    // With a line selected: its ground is lighter
    await page.keyboard.press('ArrowDown');

    const faint = await suggestionList(page).evaluate((list) => {
      type Colour = { r: number; g: number; b: number; a: number };
      const parse = (colour: string): Colour => {
        const [r, g, b, a = 1] = (colour.match(/[\d.]+/g) ?? []).map(Number);
        return { r, g, b, a };
      };
      const over = (top: Colour, under: Colour): Colour => ({
        r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1,
      });
      const ancestors = (element: Element): Element[] => (element.parentElement ? [...ancestors(element.parentElement), element] : [element]);
      const luminance = ({ r, g, b }: Colour) => {
        const [red, green, blue] = [r, g, b].map((value) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      };
      return [...list.querySelectorAll('*')]
        .filter((element) => [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()))
        .flatMap((element) => {
          const ground = ancestors(element).reduce((under, layer) => over(parse(getComputedStyle(layer).backgroundColor), under), { r: 0, g: 0, b: 0, a: 1 });
          const opacity = ancestors(element).reduce((all, layer) => all * Number(getComputedStyle(layer).opacity), 1);
          const colour = parse(getComputedStyle(element).color);
          const [light, dark] = [luminance(over({ ...colour, a: colour.a * opacity }, ground)), luminance(ground)].sort((a, b) => b - a);
          const contrast = (light + 0.05) / (dark + 0.05);
          return contrast < 4.5 ? [`${contrast.toFixed(2)} ${element.className}: ${element.textContent}`] : [];
        });
    });

    expect(faint).toEqual([]);
  });

  it('names every bar of the date histogram by its years, its number of results and what a press does', async ({ page }) => {
    await page.goto('/search?q=batavia');

    const bars = facet(page, 'Date').locator('svg').getByRole('button');
    await expect(bars.first()).toBeVisible();
    for (const name of await bars.evaluateAll((all) => all.map((bar) => bar.getAttribute('aria-label')))) {
      expect(name).toMatch(/^\d{4}–\d{4}: [\d,]+ results?\. Select these years$/);
    }
  });
});
