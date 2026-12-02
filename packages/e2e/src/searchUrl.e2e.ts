import { expect, test as it } from '@playwright/test';
import { expectUrlParams, facet, facetValue, results, search, searchField, selectedFilters } from './searchPage.ts';

const describe = it.describe;

const kamerZeeland = '05a67eb9-c02d-58de-9bd7-e39fea577b4c';

describe('search url', () => {
  it('writes the query to the url', async ({ page }) => {
    await page.goto('/search');

    await search(page, 'paard');

    await expectUrlParams(page, { q: 'paard' });
  });

  it('reads the query from the url', async ({ page }) => {
    await page.goto('/search?q=paard');

    await expect(searchField(page)).toHaveText('paard');
    await expect(results(page)).toHaveCount(10);
  });

  it('writes a selected facet value to the url, and removes it again', async ({ page }) => {
    const zeeland = facetValue(page, 'Archive', 'Deel II Kamer Zeeland');
    await page.goto('/search?q=paard');

    await zeeland.getByRole('checkbox').check({ force: true });

    await expectUrlParams(page, { q: 'paard', ead: kamerZeeland });
    await expect(selectedFilters(page)).toContainText('Archive: Deel II Kamer Zeeland');

    await selectedFilters(page).getByRole('button', { name: /remove/ }).click();

    await expectUrlParams(page, { q: 'paard', ead: null });
    await expect(selectedFilters(page)).toHaveCount(0);
  });

  it('clears the filters and leaves the query, in the url and in the bar', async ({ page }) => {
    await page.goto(`/search?q=paard&ead=${kamerZeeland}&date=1650:1700`);
    await expect(selectedFilters(page)).toContainText('Archive: Deel II Kamer Zeeland');
    await searchField(page).fill('paard zadel');

    await selectedFilters(page).getByRole('button', { name: 'Clear 2 filters' }).click();

    await expectUrlParams(page, { q: 'paard', ead: null, date: null });
    await expect(selectedFilters(page)).toHaveCount(0);
    await expect(searchField(page)).toHaveText(/^paard\s*and\s*zadel$/);
  });

  it('reads a facet value from the url', async ({ page }) => {
    const zeeland = facetValue(page, 'Archive', 'Deel II Kamer Zeeland');
    const amsterdam = facetValue(page, 'Archive', 'Deel I Heren Zeventien');

    await page.goto(`/search?q=paard&ead=${kamerZeeland}`);

    await expect(selectedFilters(page)).toContainText('Archive: Deel II Kamer Zeeland');
    await expect(zeeland.getByRole('checkbox')).toBeChecked();
    await expect(amsterdam.getByRole('checkbox')).not.toBeChecked();
  });

  it('reads the date range from the url, and writes a changed range', async ({ page }) => {
    const from = facet(page, 'Date').getByRole('textbox', { name: 'From' });
    const to = facet(page, 'Date').getByRole('textbox', { name: 'To' });

    await page.goto('/search?q=paard&date=1650:1700');

    await expect(from).toHaveValue('1650');
    await expect(to).toHaveValue('1700');
    await expect(selectedFilters(page)).toContainText('Date: 1650 - 1700');

    await to.fill('1750');
    await to.press('Enter');

    await expectUrlParams(page, { q: 'paard', date: '1650:1750' });
  });

  it('keeps the sort and the page of the url', async ({ page }) => {
    await page.goto('/search?q=paard&sort=date&page=3');

    await expect(results(page)).toHaveCount(10);
    await expectUrlParams(page, { q: 'paard', sort: 'date', page: '3' });
  });
});
