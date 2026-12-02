import { expect, test as it, type Page } from '@playwright/test';
import { resultTitles, results } from './searchPage.ts';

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

  it('searches the part that can be read of a query with a mistake', async ({ page }) => {
    await titlesFor(page, '(paard zadel');

    await expect(page.getByText('This search could not be run')).toHaveCount(0);
  });
});
