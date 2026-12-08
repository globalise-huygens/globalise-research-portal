import { expect, type Page, test as it } from '@playwright/test';
import {
  facet, facetLabels, facetValue, queryProblems, resultPages, resultRange, results, search, searchField, snippets,
} from './searchPage.ts';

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
      await expect(page.getByRole('button', { name: label, exact: true })).toHaveAttribute('aria-expanded', 'true');
    }
    await expect(facetValue(page, 'Archive', 'Deel II Kamer Zeeland')).toContainText(/\d/);
    await expect(facet(page, 'Date').getByRole('textbox', { name: 'From' })).toHaveValue('1600');
    await expect(facet(page, 'Date').getByRole('textbox', { name: 'To' })).toHaveValue('1824');
  });

  it('says which words are also searched in their variants, and lists the variants per word and method', async ({ page }) => {
    const queryExpansion = page.getByTestId('query-expansion');
    const variants = page.getByRole('dialog');

    await page.goto('/search?q=paard');

    await expect(queryExpansion.getByRole('checkbox', { name: 'Expand words' })).toBeChecked();
    await expect(queryExpansion).toContainText(/Also searching variants of paard \+\d+/);
    await queryExpansion.getByRole('button', { name: 'Show variants' }).click();

    // Everything is shown at once: the word, its methods and their variants
    await expect(variants.getByRole('checkbox', { name: /^paard, \d+ variants$/ })).toBeChecked();
    await expect(variants.getByRole('checkbox', { name: /INT Historisch Lexicon/ })).toBeChecked();
    await expect(variants.getByRole('checkbox', { name: 'paerd', exact: true }).first()).toBeChecked();
    await expect(queryExpansion.getByRole('button', { name: 'Hide variants' })).toBeVisible();
  });

  it('searches a phrase in quotes as written: only the plain words of a query have variants', async ({ page }) => {
    const queryExpansion = page.getByTestId('query-expansion');

    await page.goto('/search?q="wilde paarden" zadel');
    await expect(queryExpansion).toContainText(/Also searching variants of zadel \+\d+/);
    await expect(queryExpansion).not.toContainText('wilde');

    await page.goto('/search?q="wilde paarden"');
    await expect(page.getByTestId('result').first()).toBeVisible();
    await expect(queryExpansion).toHaveCount(0);
  });

  it('unticks a variant under every method that gives it', async ({ page }) => {
    await page.goto('/search?q=paard');
    await page.getByTestId('query-expansion').getByRole('button', { name: 'Show variants' }).click();
    // The lexicon and the word embeddings both give "paerd"
    const paerd = page.getByRole('dialog').getByRole('checkbox', { name: 'paerd', exact: true });
    await expect(paerd).toHaveCount(2);

    await paerd.first().uncheck({ force: true });

    await expect(paerd.first()).not.toBeChecked();
    await expect(paerd.last()).not.toBeChecked();
  });

  it('keeps its line while the variants are looked up, and does not wait for them when "Expand words" is off', async ({ page }) => {
    const queryExpansion = page.getByTestId('query-expansion');
    await page.goto('/search?q=paard');
    await expect(queryExpansion).toContainText('Also searching variants of paard');

    // The service does not answer until it is let through
    const held = Promise.withResolvers<undefined>();
    await page.route(queryExpansionService, async (route) => {
      await held.promise;
      await route.continue();
    });
    await search(page, 'ezel');
    await expect(queryExpansion.getByRole('status')).toHaveText('Looking up variants…');

    await queryExpansion.getByRole('checkbox', { name: 'Expand words' }).uncheck({ force: true });
    await expect(queryExpansion.getByRole('status')).toHaveText('Off: only the words as typed are searched.');
    await expect(resultRange(page)).toHaveText(/ documents$/);
    await expect(snippets(page).first()).toContainText(/ezel/i);
    held.resolve(undefined);
  });

  it('makes the list of variants as large as what it holds', async ({ page }) => {
    await page.goto('/search?q=paard');
    await page.getByTestId('query-expansion').getByRole('button', { name: 'Show variants' }).click();

    const list = await page.getByRole('dialog').boundingBox();
    const lastVariant = await page.getByRole('dialog').getByRole('checkbox').last().boundingBox();
    // No wider than a part of the screen, and no empty room under the last variant
    expect(list!.width).toBeLessThanOrEqual(44 * 16);
    expect(list!.y + list!.height - (lastVariant!.y + lastVariant!.height)).toBeLessThan(40);
  });

  it('searches the words as written when the service for spelling variants is unavailable, and says so', async ({ page }) => {
    await page.route(queryExpansionService, (route) => route.fulfill({ status: 403 }));

    await page.goto('/search?q=paard');

    await expect(results(page)).toHaveCount(10);
    await expect(page.getByTestId('query-expansion').getByRole('button', { name: 'Show variants' })).toHaveCount(0);
    await expect(page.getByTestId('query-expansion').getByRole('status'))
      .toHaveText('The expansion service could not be reached; the words are searched as typed.');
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

    await expect(page.getByTestId('no-results')).toHaveText('No documents found.');
  });

  it('shows the pages of the results, also after a search that found nothing', async ({ page }) => {
    await page.goto('/search?q=qqqzzzxxy');
    await expect(page.getByTestId('no-results')).toHaveText('No documents found.');
    await expect(resultPages(page)).toHaveCount(0);

    await search(page, 'paard');
    await expect(results(page)).toHaveCount(10);
    await resultPages(page).getByRole('button', { name: /Next/ }).click();

    await expect(resultRange(page)).toHaveText(/^11–20 of /);
    await expect(results(page)).toHaveCount(10);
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
