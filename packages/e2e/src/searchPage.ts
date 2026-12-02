import { expect, type Locator, type Page } from '@playwright/test';

export const facetLabels = ['Date', 'Archive', 'Profession', 'Document Type'];
export const hierarchyFacetLabels = ['Archive', 'Profession', 'Document Type'];

export function searchField(page: Page): Locator {
  return page.getByTestId('search-field').getByRole('textbox');
}

// The messages under the search bar about what is wrong with the query
export function queryProblems(page: Page): Locator {
  return page.getByTestId('query-problems');
}

// The picked suggestions in the search bar
export function pills(page: Page): Locator {
  return searchField(page).locator('.cm-entity');
}

// The faint "and" and "near" between the terms in the search bar
export function implicitOperators(page: Page): Locator {
  return searchField(page).locator('.cm-implicit-operator');
}

export function results(page: Page): Locator {
  return page.getByRole('listitem').filter({ has: resultTitles(page) });
}

export function resultTitles(page: Page): Locator {
  return page.getByRole('heading', { level: 2 });
}

export function snippets(page: Page): Locator {
  return page.getByTestId('snippet');
}

export function facet(page: Page, label: string): Locator {
  return page.locator('button[slot="trigger"]', { hasText: label }).locator('xpath=..');
}

export function facetValue(page: Page, facetLabel: string, value: string): Locator {
  return facet(page, facetLabel).getByRole('row', { name: value });
}

export function selectedFilters(page: Page): Locator {
  return page.getByRole('region', { name: 'Selected filters' });
}

export async function search(page: Page, query: string) {
  await searchField(page).fill(query);
  await searchField(page).press('Enter');
}

export async function expectUrlParams(page: Page, expected: Record<string, string | null>) {
  await expect.poll(() => {
    const urlParams = new URL(page.url()).searchParams;
    return Object.fromEntries(Object.keys(expected).map((key) => [key, urlParams.get(key)]));
  }).toEqual(expected);
}
