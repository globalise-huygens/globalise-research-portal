import { expect, type Page, test as it } from '@playwright/test';
import { facet, facetLabels, facetValue, queryProblems, results, search, searchField, snippets } from './searchPage.ts';

const describe = it.describe;

const queryExpansionService = 'https://kweepeer.globalise.nl/**';
const serverFunctions = '**/_serverFn/**';

describe('search page', () => {
  it('shows the search bar, the results with snippets and the facets', async ({ page }) => {
    await page.goto('/search?q=paard');

    await expect(searchField(page)).toHaveText('paard');
    await expect(results(page)).toHaveCount(10);
    await expect(snippets(page).first()).toContainText(/paard/i);
    for (const label of facetLabels) {
      await expect(facet(page, label)).toBeVisible();
      await expect(page.getByRole('button', { name: `Close ${label}`, exact: true })).toBeVisible();
    }
    await expect(facetValue(page, 'Archive', 'Deel II Kamer Zeeland')).toContainText(/\d/);
    await expect(facetValue(page, 'Profession', 'Rang')).toContainText(/\d/);
    await expect(facet(page, 'Date').getByRole('textbox', { name: 'From' })).toHaveValue('1600');
  });

  it('shows the query expansions of the search terms', async ({ page }) => {
    const queryExpansion = page.getByRole('button', { name: /applied synonyms/ });
    const expansions = page.getByRole('dialog');

    await page.goto('/search?q=paard');

    await expect(queryExpansion).toContainText('paard');
    await queryExpansion.click();
    await expect(expansions.getByRole('checkbox', { name: /paard/ })).toBeChecked();
    await expansions.getByRole('button', { name: /Term:/ }).click();
    await expect(expansions.getByRole('checkbox', { name: /INT Historisch Lexicon/ })).toBeChecked();
    await expansions.getByRole('button', { name: /INT Historisch Lexicon/ }).click();
    await expect(expansions.getByRole('checkbox', { name: 'paerd', exact: true })).toBeChecked();
  });

  it('searches the words as written when the service for spelling variants is unavailable, and says so', async ({ page }) => {
    await page.route(queryExpansionService, (route) => route.fulfill({ status: 403 }));

    await page.goto('/search?q=paard');

    await expect(results(page)).toHaveCount(10);
    await expect(page.getByText(/applied synonyms/)).toHaveCount(0);
    await expect(page.getByRole('status')).toHaveText('The spelling variants could not be loaded. The words are searched as written.');
  });

  it('focuses the search bar when opened by a link to the search bar', async ({ page }) => {
    await page.goto('/search#archive-search');

    await expect(searchField(page)).toBeFocused();
  });

  it('leaves the focus alone when opened without a link to the search bar', async ({ page }) => {
    await page.goto('/search');

    await expect(results(page)).toHaveCount(10);
    await expect(searchField(page)).not.toBeFocused();
  });

  it('tells when nothing is found', async ({ page }) => {
    await page.goto('/search?q=qqqzzzxxy');

    await expect(page.getByText('No documents found.')).toBeVisible();
  });

  it('loads more results at the end of the list, also after a search that found nothing', async ({ page }) => {
    await page.goto('/search?q=qqqzzzxxy');
    await expect(page.getByText('No documents found.')).toBeVisible();

    await search(page, 'paard');
    await expect(results(page)).toHaveCount(10);
    await scrollToEndOfResults(page);

    await expect(results(page)).toHaveCount(20);
  });

  it('tells when more results cannot be loaded, and loads them with "Try again"', async ({ page }) => {
    const message = page.getByRole('alert').filter({ hasText: 'More results could not be loaded.' });
    await page.goto('/search?q=paard');
    await expect(results(page)).toHaveCount(10);

    await page.route(serverFunctions, (route) => route.abort());
    await scrollToEndOfResults(page);
    await expect(message).toBeVisible();
    await expect(results(page)).toHaveCount(10);

    await page.unroute(serverFunctions);
    await message.getByRole('button', { name: 'Try again' }).click();

    await expect(results(page)).toHaveCount(20);
  });

  it('does not run a query with an error from the address bar, says why, and searches again', async ({ page }) => {
    await page.goto('/search?q=(paard NOT zadel)~5');

    await expect(queryProblems(page)).toContainText('NOT can’t be used inside ( … )~N.');
    await expect(page.getByText('This query has an error, so it is not searched.')).toBeVisible();
    await expectPageAroundTheSearch(page);

    await search(page, 'paard');

    await expect(results(page)).toHaveCount(10);
    await expect(queryProblems(page)).toHaveCount(0);
    await expect(page.getByText('This query has an error')).toHaveCount(0);
  });

  it('sends a failed search again with "Try again"', async ({ page }) => {
    const message = page.getByRole('alert').filter({ hasText: 'This search could not be run.' });
    await page.route(serverFunctions, (route) => route.abort());

    await page.goto('/search?q=paard');
    await expect(message).toBeVisible();

    await page.unroute(serverFunctions);
    await message.getByRole('button', { name: 'Try again' }).click();

    await expect(results(page)).toHaveCount(10);
  });

  it('sends a failed search again when it is searched again later', async ({ page }) => {
    const message = page.getByRole('alert').filter({ hasText: 'This search could not be run.' });
    await page.route(serverFunctions, (route) => route.abort());

    await page.goto('/search?q=paard');
    await expect(message).toBeVisible();

    await page.unroute(serverFunctions);
    await search(page, 'ezel');
    await expect(snippets(page).first()).toContainText(/ezel/i);
    await search(page, 'paard');

    await expect(snippets(page).first()).toContainText(/paard/i);
  });
});

async function expectPageAroundTheSearch(page: Page) {
  await expect(page.getByRole('link', { name: 'Search', exact: true })).toBeVisible();
  await expect(searchField(page)).toBeVisible();
}

async function scrollToEndOfResults(page: Page) {
  await results(page).first().hover();
  await page.mouse.wheel(0, 100_000);
}
