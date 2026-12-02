import { type BrowserContext, expect, type Page, test as it } from '@playwright/test';
import { facet, hierarchyFacetLabels, resultTitles, selectedFilters, snippets } from './searchPage.ts';
import { baselineUrl, vibeUrl } from './urls.ts';

const describe = it.describe;

const gouverneur = 'f9b372d9-3a15-4b12-9569-35532a7db831|31d45e82-9086-41b6-a3b7-1c35f9d63068';
const kamerZeeland = '05a67eb9-c02d-58de-9bd7-e39fea577b4c';
const documentType = 'a2d39dbb-9ab0-4569-a684-6d240ae5d7d6';

const searches = [
  ['a query', '/search?q=paard'],
  ['a query with a profession', `/search?q=paard&profession=${encodeURIComponent(gouverneur)}`],
  ['a query with an archive, a sort and a page', `/search?q=paard&ead=${kamerZeeland}&sort=date&page=3`],
  ['a document type', `/search?document_type=${documentType}`],
  ['a query with a document type, which finds nothing', `/search?q=paard&document_type=${documentType}`],
];

/**
 * Compares the search of this package with the current search of `@globalise/search`,
 * which runs without `VITE_SEARCH_VIBE` at {@link baselineUrl}.
 */
describe('same as the current search', () => {
  for (const [name, path] of searches) {
    it(`shows the same results and facets for ${name}`, async ({ context }) => {
      const vibe = await openSearch(context, vibeUrl + path);
      const current = await openSearch(context, baselineUrl + path);

      await expect(async () => {
        expect(await readSearch(vibe)).toEqual(await readSearch(current));
      }).toPass();
    });
  }
});

async function openSearch(context: BrowserContext, url: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto(url);
  await expectLoaded(page);
  return page;
}

async function expectLoaded(page: Page) {
  // The current search shows an empty list when nothing is found:
  const resultList = page.locator('[class*="_results_"] > ul').or(page.getByText('No documents found.'));
  await expect(resultList).toBeAttached();
  await expect(page.getByRole('treegrid')).toHaveCount(hierarchyFacetLabels.length);
  await expect(page.locator('[class*="_pending_"]')).toHaveCount(0);
}

async function readSearch(page: Page) {
  const pageSize = 10;
  return {
    urlParams: new URL(page.url()).search,
    titles: (await resultTitles(page).allInnerTexts()).slice(0, pageSize),
    firstSnippets: (await snippets(page).allInnerTexts()).slice(0, pageSize),
    selectedFilters: await selectedFilters(page).allInnerTexts(),
    facets: await Promise.all(hierarchyFacetLabels.map((label) => facet(page, label).getByRole('row').allInnerTexts())),
  };
}
