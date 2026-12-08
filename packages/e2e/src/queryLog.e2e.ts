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

  it('does not get a query with an error, which is not searched', async ({ page }) => {
    const sent = logRequests(page);
    await page.goto('/search?q=%22paard');
    await expect(page.getByText('This query has an error, so it is not searched.')).toBeVisible();
    await settle(page);
    expect(sent).toHaveLength(0);
  });
});
