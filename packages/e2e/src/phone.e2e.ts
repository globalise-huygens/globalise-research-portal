import { expect, test as it, type Page } from '@playwright/test';
import {
  expectResultsLoaded, expectTabsCounted, resultRange, results, resultTab, resultTitles, searchField, selectedFilters, snippets,
  suggestionList, tabLabels, tick,
} from './searchPage.ts';

const describe = it.describe;

const width = 390;

// Nothing is wider than the screen: the page does not scroll sideways
async function expectFitsScreen(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
}

// The number of results of the open tab, from "1–10 of 92 ships"
async function resultCount(page: Page): Promise<number> {
  await expectResultsLoaded(page);
  const total = /of ([\d,]+)/.exec(await resultRange(page).innerText())?.[1] ?? '0';
  return Number(total.replaceAll(',', ''));
}

/**
 * The search on a phone, from the bar to the viewer, by touch (task 12): the search, the tabs,
 * the filters as a panel behind their button, and the results. Each part has its own tests on
 * this width in the file of that part; this one is the way through all of them.
 */
describe('on a phone', () => {
  it.use({ viewport: { width, height: 844 }, hasTouch: true });

  it('searches, opens a tab, filters in the panel of the filters, and opens a document, without scrolling sideways', async ({ page }) => {
    // The search: the bar with its suggestions
    await page.goto('/search');
    await searchField(page).tap();
    await page.keyboard.type('batavia');
    await expect(suggestionList(page)).toBeVisible();
    const list = (await suggestionList(page).boundingBox())!;
    expect(list.x).toBeGreaterThanOrEqual(0);
    expect(list.x + list.width).toBeLessThanOrEqual(width);
    await page.keyboard.press('Enter');

    await expect(results(page)).toHaveCount(10);
    await expect(snippets(page).first()).toBeVisible();
    await expectFitsScreen(page);

    // The tabs: each with its icon and its count on the screen (its name is for a screen reader)
    await expectTabsCounted(page);
    for (const label of tabLabels) {
      const tab = (await resultTab(page, label).boundingBox())!;
      expect(tab.x, label).toBeGreaterThanOrEqual(0);
      expect(tab.x + tab.width, label).toBeLessThanOrEqual(width);
    }
    await resultTab(page, 'Ships').tap();
    await expect(resultTab(page, 'Ships')).toHaveAttribute('aria-selected', 'true');
    await expect(resultTitles(page).first()).toContainText(/batavia/i);
    const ships = await resultCount(page);
    await expectFitsScreen(page);

    // The filters: a panel behind their button, over the page
    await expect(page.getByTestId('facet')).toHaveCount(0);
    await page.getByRole('button', { name: 'Open filters' }).tap();
    const filters = page.getByRole('dialog');
    await expect(filters.getByRole('heading', { name: 'Filters' })).toBeVisible();
    await tick(filters.locator('[data-test="facet"][data-facet="Place"]').getByRole('row', { name: 'Jakarta' }));
    await filters.getByRole('button', { name: 'Close filters' }).tap();
    await expect(filters).toHaveCount(0);

    // The results: fewer of them, and the filter as a chip that takes it away
    await expect(selectedFilters(page)).toContainText('Place: Jakarta');
    await expect.poll(() => resultCount(page)).toBeLessThan(ships);
    await expectFitsScreen(page);
    await selectedFilters(page).getByRole('button', { name: 'Remove the filter Place: Jakarta' }).tap();
    await expect(selectedFilters(page)).toHaveCount(0);
    await expect.poll(() => resultCount(page)).toBe(ships);

    // A document: from its snippet to the viewer
    await resultTab(page, 'Documents').tap();
    await expect(snippets(page).first()).toBeVisible();
    await snippets(page).first().tap();
    await expect(page).toHaveURL(/\/hdl:20\.500\.14722\/inventory:\d+\/.*q=batavia/);
    await expectFitsScreen(page);
  });

  // Lodewijk, 5 December: the globe could not be zoomed on a phone (DECISIONS.md, decision 235)
  it('zooms the globe of the filters with two fingers, and turns it with the one that stays', async ({ page }) => {
    await page.goto('/search?tab=ships&q=batavia');
    await page.getByRole('button', { name: 'Open filters' }).tap();
    const canvas = page.getByRole('dialog').getByTestId('results-globe').locator('canvas');
    await canvas.scrollIntoViewIfNeeded();
    // Until the globe has turned to its places
    await page.waitForTimeout(2500);
    const box = (await canvas.boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];

    // Touches with two fingers are sent through the browser itself: the page has one finger
    const browser = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', fingers: [number, number][]) => browser
      .send('Input.dispatchTouchEvent', { type, touchPoints: fingers.map(([left, top], id) => ({ x: left, y: top, id })) });
    const pinch = async (from: number, to: number) => {
      await touch('touchStart', [[x - from, y]]);
      await touch('touchStart', [[x - from, y], [x + from, y]]);
      const step = from < to ? 10 : -10;
      for (let apart = from; apart !== to; apart += step) {
        await touch('touchMove', [[x - apart - step, y], [x + apart + step, y]]);
      }
    };
    // How much of the canvas the globe covers, in percent, and what it shows: the picture itself
    const drawn = () => canvas.evaluate((element: HTMLCanvasElement) => {
      const { data } = element.getContext('2d')!.getImageData(0, 0, element.width, element.height);
      let covered = 0;
      for (let at = 3; at < data.length; at += 4) {
        covered += data[at] > 0 ? 1 : 0;
      }
      return { covered: Math.round(100 * covered / (element.width * element.height)), picture: element.toDataURL() };
    });
    // A whole globe is a circle in a square: 79% of it
    expect((await drawn()).covered).toBeLessThan(85);

    // Apart: the globe is larger than its canvas
    await pinch(20, 100);
    await expect.poll(async () => (await drawn()).covered).toBe(100);

    // One finger is lifted: the globe stays as it is, and turns with the finger that is left
    await touch('touchEnd', [[x - 100, y]]);
    await page.waitForTimeout(300);
    const zoomed = await drawn();
    await touch('touchMove', [[x - 100, y]]);
    expect((await drawn()).picture).toBe(zoomed.picture);
    await touch('touchMove', [[x - 40, y]]);
    await touch('touchEnd', []);
    await expect.poll(async () => (await drawn()).picture).not.toBe(zoomed.picture);
    expect((await drawn()).covered).toBe(100);

    // Together, from the sides of the globe, further than it goes: the whole globe again, and no smaller
    await pinch(Math.floor(box.width / 20) * 10 - 10, 10);
    await touch('touchEnd', []);
    await expect.poll(async () => (await drawn()).covered).toBeLessThan(85);
    expect((await drawn()).covered).toBeGreaterThan(70);

    // A finger on the page next to the globe is no part of a gesture on it: the globe turns
    // with the finger that is on it, and is no larger
    const besideGlobe = box.y > 60 ? box.y - 40 : box.y + box.height + 40;
    const whole = await drawn();
    await touch('touchStart', [[x, y]]);
    await touch('touchStart', [[x, y], [x, besideGlobe]]);
    await touch('touchMove', [[x + 30, y], [x, besideGlobe]]);
    await touch('touchEnd', []);
    await expect.poll(async () => (await drawn()).picture).not.toBe(whole.picture);
    expect((await drawn()).covered).toBeLessThan(85);
  });
});
