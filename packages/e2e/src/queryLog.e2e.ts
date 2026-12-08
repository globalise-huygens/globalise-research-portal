import { expect, test as it, type Page, type Request } from '@playwright/test';
import { expectUrlParams, facetValue, isServerFunction, resultTabs, results, search, tick } from './searchPage.ts';

const describe = it.describe;

// The requests that keep a search in the query log, with what they send
function logRequests(page: Page): string[] {
  const sent: string[] = [];
  page.on('request', (request: Request) => {
    if (isServerFunction(request.url(), 'logSearchQuery')) {
      sent.push(request.postData() ?? '');
    }
  });
  return sent;
}

// What a request sends for `filtered`, the last of its values: seroval writes true as 2 and false as 3
const filtered = (wasOn: boolean) => new RegExp(`"filtered"\\],"v":\\[.*\\{"t":2,"s":${wasOn ? 2 : 3}\\}\\]`);

// Room for a request that should not come
const settle = (page: Page) => page.waitForTimeout(1000);

// A query is logged once, with the number of results of its tab (task 20)
describe('the query log', () => {
  it('gets a query once its results are there, and not again for another page, order, tab or filter', async ({ page }) => {
    const sent = logRequests(page);
    await page.goto('/search?q=paard');
    await expect(results(page)).toHaveCount(10);
    await expect.poll(() => sent).toHaveLength(1);
    expect(sent[0]).toContain('paard');
    expect(sent[0]).toContain('documents');

    await page.getByRole('button', { name: /Next page/ }).click();
    await expectUrlParams(page, { page: '2' });
    await page.getByTestId('sort-by-date').click();
    await expectUrlParams(page, { sort: 'oldest' });
    await tick(facetValue(page, 'Archive', 'Deel II Kamer Zeeland'));
    await expect(results(page).first()).toBeVisible();
    await resultTabs(page).getByRole('tab', { name: /^Persons/ }).click();
    await expectUrlParams(page, { tab: 'persons' });
    await settle(page);
    expect(sent).toHaveLength(1);

    await search(page, 'peper');
    await expect.poll(() => sent).toHaveLength(2);
    expect(sent[1]).toContain('peper');
  });

  // After the back button the url has the query before, while the results are still of the last one
  it('gets the query of the back button with its own number of results', async ({ page }) => {
    const sent = logRequests(page);
    await page.goto('/search?q=paard');
    await expect.poll(() => sent).toHaveLength(1);
    await search(page, 'peper');
    await expect.poll(() => sent).toHaveLength(2);

    await page.goBack();
    await expect.poll(() => sent).toHaveLength(3);
    await settle(page);
    expect(sent).toHaveLength(3);
    // What was sent for it the first time: not with the number of results of `peper`
    expect(sent[2]).toBe(sent[0]);
  });

  // The number of results is that with the filters, so the log gets whether one was on, not which
  it('gets whether a filter was on when the query was searched', async ({ page }) => {
    const sent = logRequests(page);
    await page.goto('/search?q=paard');
    await expect.poll(() => sent).toHaveLength(1);
    expect(sent[0]).toMatch(filtered(false));

    await tick(facetValue(page, 'Archive', 'Deel II Kamer Zeeland'));
    await expect(results(page).first()).toBeVisible();
    await search(page, 'peper');
    await expect.poll(() => sent).toHaveLength(2);
    expect(sent[1]).toContain('peper');
    expect(sent[1]).toMatch(filtered(true));
  });

  it('gets the same query again after the search bar was emptied', async ({ page }) => {
    const sent = logRequests(page);
    await page.goto('/search?q=paard');
    await expect.poll(() => sent).toHaveLength(1);

    await search(page, '');
    await expectUrlParams(page, { q: null });
    await expect(results(page)).toHaveCount(10);
    await search(page, 'paard');
    await expect.poll(() => sent).toHaveLength(2);
    expect(sent[1]).toBe(sent[0]);
  });

  it('does not get a query with an error, which is not searched', async ({ page }) => {
    const sent = logRequests(page);
    await page.goto('/search?q=%22paard');
    await expect(page.getByText('This query has an error, so it is not searched.')).toBeVisible();
    await settle(page);
    expect(sent).toHaveLength(0);
  });
});
