import { expect, type Locator, type Page } from '@playwright/test';

// The facets of the documents; those of every tab are in facets.e2e.ts
export const facetLabels = ['Date', 'Archive', 'Document type', 'Settlement', 'Language'];

export function searchField(page: Page): Locator {
  return page.getByTestId('search-field').getByRole('textbox');
}

// The query in the search bar as it is written, with a pill as its text: copied, as a user would.
// The text on the page also has the faint "and" and "near", which are not part of the query.
// This selects all of the bar
export async function textOf(page: Page): Promise<string> {
  await searchField(page).press('ControlOrMeta+a');
  return searchField(page).evaluate((bar) => {
    const clipboardData = new DataTransfer();
    bar.dispatchEvent(new ClipboardEvent('copy', { clipboardData, bubbles: true, cancelable: true }));
    return clipboardData.getData('text/plain');
  });
}

// The messages under the search bar about what is wrong with the query
export function queryProblems(page: Page): Locator {
  return page.getByTestId('query-problems');
}

// The line under the search bar that reads the query back in a sentence
export function queryReading(page: Page): Locator {
  return page.getByTestId('query-reading');
}

// The picked suggestions in the search bar
export function pills(page: Page): Locator {
  return searchField(page).locator('.cm-entity');
}

// The card of a pill that is clicked
export function pillCard(page: Page): Locator {
  return page.getByTestId('pill-card');
}

// A way to search what a pill stands for, in its card: "This person", "Any person whose name contains …"
export function pillWay(page: Page, name: string | RegExp): Locator {
  return pillCard(page).getByRole('radio', { name });
}

// The faint "and" and "near" between the terms in the search bar
export function implicitOperators(page: Page): Locator {
  return searchField(page).locator('.cm-implicit-operator');
}

// The list of suggestions under the search bar
export function suggestionList(page: Page): Locator {
  return page.getByTestId('search-field').getByRole('listbox');
}

// The suggestions, or those with this label: a text is the whole label
export function suggestions(page: Page, label?: string | RegExp): Locator {
  const all = suggestionList(page).getByRole('option');
  return label === undefined ? all : all.filter({ has: page.locator('.cm-completionLabel').getByText(label, { exact: true }) });
}

// The lines of the tree around a concept or event in the list: what is above it, itself, and what
// is below it. A concept can be in the list twice: as a match, and in the tree
export function treeSuggestions(page: Page, label?: string | RegExp): Locator {
  return suggestions(page, label).filter({ has: page.locator('.cm-suggestion-indent') });
}

// The line of the tree that the tree is around
export function currentSuggestion(page: Page): Locator {
  return suggestions(page).filter({ has: page.locator('.cm-suggestion-current') });
}

// The headings of the groups of suggestions
export function suggestionHeadings(page: Page): Locator {
  return suggestionList(page).locator('completion-section');
}

/**
 * Types in the search bar as a user does, key by key, and waits for the suggestions. The list
 * ignores keys in the first moment after it opens, so that a key that was meant for the bar does
 * not pick a suggestion; the wait is for the keys that a test presses next.
 */
export async function typeForSuggestions(page: Page, text: string) {
  await searchField(page).click();
  await page.keyboard.type(text);
  await expect(suggestionList(page)).toBeVisible();
  await page.waitForTimeout(150);
}

export function results(page: Page): Locator {
  return page.getByRole('listitem').filter({ has: resultTitles(page) });
}

// The title of each result: a heading, as the heading of the filters is
export function resultTitles(page: Page): Locator {
  return page.getByRole('heading', { level: 2 }).and(page.getByTestId('result-title'));
}

export function snippets(page: Page): Locator {
  return page.getByTestId('snippet');
}

// The facet with exactly this label: "Place" is not "Place type"
export function facet(page: Page, label: string): Locator {
  return page.locator(`[data-test="facet"][data-facet="${label}"]`);
}

// The labels of the facets in the sidebar, in their order
export function facetHeadings(page: Page): Locator {
  return page.getByTestId('facet').locator('> button[slot="trigger"]');
}

export function facetValue(page: Page, facetLabel: string, value: string): Locator {
  return facet(page, facetLabel).getByRole('row', { name: value });
}

// The values that a facet lists
export function facetValues(page: Page, facetLabel: string): Locator {
  return facet(page, facetLabel).getByRole('row');
}

// The label of each value that a facet lists
export async function facetValueLabels(page: Page, facetLabel: string): Promise<string[]> {
  await expect(facetValues(page, facetLabel).first()).toBeVisible();
  // A row is named by the label of its value
  return facetValues(page, facetLabel).evaluateAll((rows) => rows.map((row) => row.getAttribute('aria-label') ?? ''));
}

// How many results a value of a facet has, with the query and the other filters
export async function facetCount(value: Locator): Promise<number> {
  const count = value.getByLabel('Amount of results');
  await expect(count).toHaveText(/\d/);
  return Number((await count.innerText()).replaceAll(',', ''));
}

// Ticks a value of a facet as a user does: with a click on its row. The checkbox itself is not
// on the screen, and a list redraws its rows while the page scrolls to it
export async function tick(value: Locator) {
  await value.locator('label').click();
  await expect(value.getByRole('checkbox')).toBeChecked();
}

// The "+" of a value of a facet, which writes the value in the search bar
export function addToSearch(value: Locator): Locator {
  return value.getByTestId('add-to-search');
}

// The search field above the facets
export function facetSearch(page: Page): Locator {
  return page.getByTestId('facet-search').getByRole('searchbox');
}

// The chips of the selected filters above the results. On a phone the panel of the filters has them too
export function selectedFilters(page: Page): Locator {
  return page.getByTestId('results-of-tab').getByRole('region', { name: 'Selected filters' });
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

export const tabLabels = ['Documents', 'Persons', 'Places', 'Ships', 'Organisations', 'Polities & rulers', 'Conversions', 'Concepts'];

// The row of tabs above the results
export function resultTabs(page: Page): Locator {
  return page.getByTestId('result-tabs');
}

// The tab with this label; its name also has its count, as in "Ships (92)". The open tab shows
// its name; on the others it is there for a screen reader
export function resultTab(page: Page, label: string): Locator {
  return resultTabs(page).getByRole('tab', { name: new RegExp(`^${label.replace('&', '\\&')} `) });
}

// The count of a tab: the number itself, as "44,736", which the open tab shows and the tab keeps
// for the others, or the "–" of a tab that can't search the query
export async function tabCount(page: Page, label: string): Promise<string> {
  const count = resultTab(page, label).getByTestId('tab-count');
  const exact = await count.getAttribute('data-count');
  return exact === null ? (await count.innerText()).replace(/[()]/g, '') : Number(exact).toLocaleString('en-US');
}

// The count of a tab as the tab shows it, without the brackets: "92", "~ 45k", or "–"
export async function shownTabCount(page: Page, label: string): Promise<string> {
  return (await resultTab(page, label).getByTestId('tab-count').innerText()).replace(/[()]/g, '').replace('\u00a0', ' ');
}

// The tooltip that is open: one at a time
export function tooltip(page: Page): Locator {
  return page.getByRole('tooltip');
}

// Waits until the tabs show the counts of the search that is in the url
export async function expectTabsCounted(page: Page) {
  await expect(resultTabs(page)).toHaveAttribute('aria-busy', 'false');
}

// The file of the server function that a request calls, from its id in the url; empty for another request
function serverFunctionFile(url: string): string {
  const id = /\/_serverFn\/([^/?]+)/.exec(url)?.[1];
  return id === undefined ? '' : Buffer.from(decodeURIComponent(id), 'base64url').toString();
}

// Whether a request is a call of the server function in this file of the search package
export function isServerFunction(url: string, file: string): boolean {
  return serverFunctionFile(url).includes(`/${file}.server`);
}

// Whether a request is a call of a server function of the search package, and not of the rest of
// the page, such as the content index of the footer
export function isSearchServerFunction(url: string): boolean {
  return serverFunctionFile(url).includes('/packages/search/');
}

// The date in front of each result; empty for a result without one
export function resultDates(page: Page): Locator {
  return page.getByTestId('result-date');
}

// The parts of the line under the title of a result
export function resultSubline(result: Locator): Locator {
  return result.getByTestId('result-subline').getByRole('listitem');
}

// Which of the results are shown, as in "11–20 of 92 ships"
export function resultRange(page: Page): Locator {
  return page.getByTestId('result-range');
}

// The buttons to go to another page of the results, around "Page 4 of 2298"
export function resultPages(page: Page): Locator {
  return page.getByRole('navigation', { name: 'Pages of results' });
}

// The number of the open page, which can be typed over
export function pageNumber(page: Page): Locator {
  return resultPages(page).getByRole('textbox', { name: /^Current page number/ });
}

// The orders that go two ways are one button each, "Date" and "Inv. no." with an arrow. Its name
// says which way it sorts, or will sort
const twoWayOrders: Record<string, { name: string; button: string }> = {
  'Oldest first': { name: 'Date, oldest first', button: 'sort-by-date' },
  'Newest first': { name: 'Date, newest first', button: 'sort-by-date' },
  'Inventory number': { name: 'Inventory number, lowest first', button: 'sort-by-inventory' },
  'Inventory number, highest first': { name: 'Inventory number, highest first', button: 'sort-by-inventory' },
};

// The choice of how the results are ordered: "Relevance", "Oldest first", "Newest first",
// "Inventory number" (the lowest first) or "Inventory number, highest first"
export function resultOrder(page: Page, label: string): Locator {
  return page.getByRole('radiogroup', { name: 'Order of the results' }).getByRole('radio', { name: twoWayOrders[label]?.name ?? label, exact: true });
}

// Picks an order as a user does: a button that goes two ways turns the order when it is pressed again
export async function orderBy(page: Page, label: string) {
  const twoWay = twoWayOrders[label];
  if (!twoWay) {
    await resultOrder(page, label).click();
    return;
  }
  const isChosen = async () => await resultOrder(page, label).count() === 1 && await resultOrder(page, label).isChecked();
  for (let press = 0; press < 2 && !(await isChosen()); press++) {
    await page.getByTestId(twoWay.button).click();
    await expect(page.getByTestId(twoWay.button)).toBeChecked();
  }
  await expect(resultOrder(page, label)).toBeChecked();
}

// The choice of how many results a page has
export function pageSize(page: Page, size: number): Locator {
  return page.getByRole('radiogroup', { name: 'Results per page' }).getByRole('radio', { name: String(size), exact: true });
}

// Waits until the list shows the page of results that the url asks for
export async function expectResultsLoaded(page: Page) {
  await expect(page.getByTestId('result-page')).toHaveAttribute('aria-busy', 'false');
}

// Whether a request asks for results of this tab. The app writes the request in its own form, in
// which the tab is the first value: {"k":["index",…],"v":[{"t":1,"s":"ships"},…
export function isSearchOfTab(url: string, body: string | null, tab: string): boolean {
  return isServerFunction(url, 'search') && new RegExp(`"k":\\["index",[^\\]]*\\],"v":\\[\\{"t":1,"s":"${tab}"\\}`).test(body ?? '');
}
