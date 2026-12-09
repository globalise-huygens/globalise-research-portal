import { expect, test as it, type Page } from '@playwright/test';
import { facet, isSearchServerFunction, queryProblems, resultTitles, results } from './searchPage.ts';

const describe = it.describe;

// The query language of task 2 on the search page: the new syntax reaches the index. What each kind of
// pill finds is task 3; the parser itself is tested in packages/search/src/fields/queryLanguage.spec.ts.
describe('query language', () => {
  async function titlesFor(page: Page, query: string): Promise<string[]> {
    await page.goto(`/search?q=${encodeURIComponent(query)}`);
    await expect(results(page)).toHaveCount(10);
    return resultTitles(page).allTextContents();
  }

  it('finds the same documents with ( … )~N as with near( … )', async ({ page }) => {
    const proximity = await titlesFor(page, '(paard zadel)~5');
    const near = await titlesFor(page, 'near(paard, zadel, 5)');

    expect(proximity).toEqual(near);
  });

  it('finds a word where it is not a place, with NOT IN', async ({ page }) => {
    await titlesFor(page, 'batavia NOT IN place:*');
    await titlesFor(page, 'batavia NOT IN place');
  });

  it('finds a number as a word', async ({ page }) => {
    await titlesFor(page, '1680');
  });

  it('does not search a query with a mistake, and says what the mistake is', async ({ page }) => {
    // The search asks the server nothing: not the results, the tabs or a filter. The footer
    // still loads the index of the content pages
    const asked: string[] = [];
    page.on('request', (request) => {
      if (isSearchServerFunction(request.url())) {
        asked.push(request.url());
      }
    });
    await page.goto(`/search?q=${encodeURIComponent('(paard zadel')}`);

    await expect(queryProblems(page)).toContainText('This bracket is not closed.');
    await expect(page.getByText('This query has an error, so it is not searched.')).toBeVisible();
    await expect(results(page)).toHaveCount(0);
    await page.waitForTimeout(2000);
    expect(asked).toEqual([]);
    await expect(facet(page, 'Archive').getByRole('row')).toHaveCount(0);
    await expect(facet(page, 'Date').getByRole('slider')).toHaveCount(0);
  });

  it('searches a pasted sentence of more words than get spelling variants', async ({ page }) => {
    const words = ['aan', 'de', 'edele', 'heeren', 'bewinthebberen', 'der', 'generale', 'nederlandsche', 'geoctroyeerde', 'oostindische',
      'compagnie', 'ter', 'vergadering', 'van', 'seventiene', 'binnen', 'amsterdam', 'onse', 'jongste', 'missive', 'was', 'gedateert',
      'den', 'laetsten', 'november', 'des', 'voorleden', 'jaers', 'waer', 'van', 'copie', 'hier', 'nevens', 'gaet', 'sedert', 'sijn',
      'alhier', 'wel', 'aangecomen', 'schepen', 'met', 'peper', 'nagelen', 'noten', 'foelie', 'caneel', 'zijde', 'suiker', 'rijs',
      'koper', 'tin', 'goud', 'silver', 'ijser', 'hout', 'steen', 'zout', 'olie', 'wijn', 'bier'];

    await page.goto(`/search?q=${encodeURIComponent(words.join(' OR '))}`);

    await expect(results(page)).toHaveCount(10, { timeout: 30_000 });
    await expect(page.getByText('This search could not be run.')).toHaveCount(0);
  });

  it('takes a period in the address that is none as no filter, and searches', async ({ page }) => {
    for (const date of ['1700', 'abc', '1700:1600']) {
      await page.goto(`/search?q=batavia&date=${date}`);

      await expect(results(page), date).toHaveCount(10);
      await expect(page.getByRole('region', { name: 'Selected filters' }), date).toHaveCount(0);
    }
  });
});
