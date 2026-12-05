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
});
