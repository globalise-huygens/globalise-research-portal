import { expect, test as it, type Locator, type Page } from '@playwright/test';
import { expectResultsLoaded, results, snippets } from './searchPage.ts';

const describe = it.describe;

const search = '/search?q=rijst&page=2';

// The snippet or the title that the page came back to
const opened = (page: Page): Locator => page.locator('[aria-current="true"]');

const titleOf = (result: Locator): Locator => result.getByTestId('result-title').getByRole('link');

async function openSearch(page: Page, address = search) {
  await page.goto(address);
  await expectResultsLoaded(page);
  await expect(snippets(page).first()).toBeVisible();
}

// Waits until the viewer is there
async function expectViewer(page: Page) {
  await expect(page).toHaveURL(/inventory:/);
  await expect(page.getByTestId('facsimile-labels').first()).toBeVisible();
}

// Follows a link of a result to the viewer
async function openInViewer(page: Page, link: Locator) {
  await link.click();
  await expectViewer(page);
}

// A snippet of a document far down the list, where the list does not open: a document gets its
// snippets when it comes into view
async function snippetFarDown(page: Page, place = 0): Promise<Locator> {
  const document = results(page).nth(6);
  await document.scrollIntoViewIfNeeded();
  const snippet = document.getByTestId('snippet').nth(place);
  await expect(snippet).toBeVisible();
  return snippet;
}

// The text of a link as the page has it, without the line breaks of how it is laid out
const textOf = async (link: Locator): Promise<string> => (await link.textContent()) ?? '';

// Where the middle of an element is in the part of the page that scrolls: 0 is its top, 1 its bottom
function placeInPage(element: Locator): Promise<number> {
  return element.evaluate((node) => {
    const page = node.closest('.site-content')!.getBoundingClientRect();
    const rect = node.getBoundingClientRect();
    return (rect.top + rect.height / 2 - page.top) / page.height;
  });
}

// In the middle of the page, give or take the snippets above it that come after it
async function expectInMiddle(element: Locator) {
  await expect(element).toBeInViewport();
  await expect.poll(() => placeInPage(element)).toBeGreaterThan(0.25);
  expect(await placeInPage(element)).toBeLessThan(0.75);
}

// The way back to the result that was opened: from the viewer, or from an object card (task 21)
describe('the result that was opened', () => {
  it('comes back to the snippet that was opened, with the back button', async ({ page }) => {
    await openSearch(page);
    const snippet = await snippetFarDown(page, 1);
    const text = await textOf(snippet);
    await openInViewer(page, snippet);

    await page.goBack();

    await expect(page).toHaveURL(search);
    await expect(opened(page)).toHaveCount(1);
    await expect(opened(page)).toHaveText(text);
    await expect(opened(page)).toBeFocused();
    await expectInMiddle(opened(page));
  });

  // The press of a key comes after the router has left the search: the address that is
  // remembered is that of the search all the same
  it('comes back to a snippet that was followed with the keyboard', async ({ page }) => {
    await openSearch(page);
    const snippet = await snippetFarDown(page);
    const text = await textOf(snippet);
    await snippet.focus();
    await page.keyboard.press('Enter');
    await expectViewer(page);

    await page.goBack();

    await expect(opened(page)).toHaveText(text);
    await expectInMiddle(opened(page));
  });

  it('lists the snippets again that "Show all" listed', async ({ page }) => {
    await openSearch(page);
    // The first document that has more snippets; by its place, as its button goes when all are listed
    await expect(page.getByTestId('more-snippets').first()).toBeVisible();
    const place = await results(page).evaluateAll((items) => items.findIndex((item) => item.querySelector('[data-test="more-snippets"]')));
    const document = results(page).nth(place);
    await document.getByTestId('more-snippets').click();
    await expect(document.getByTestId('snippet').nth(3)).toBeVisible();
    const snippet = document.getByTestId('snippet').last();
    const text = await textOf(snippet);
    await openInViewer(page, snippet);

    await page.goBack();

    await expect(opened(page)).toHaveText(text);
    await expectInMiddle(opened(page));
  });

  it('comes back to a document that was opened by its title', async ({ page }) => {
    await openSearch(page);
    const title = titleOf(results(page).nth(7));
    const text = await textOf(title);
    await openInViewer(page, title);

    await page.goBack();

    await expect(opened(page)).toHaveCount(1);
    await expect(opened(page)).toHaveText(text);
    await expect(opened(page)).toBeFocused();
    await expectInMiddle(opened(page));
  });

  // A record opens its object card, on every tab but the documents
  for (const tab of ['persons', 'places', 'ships']) {
    it(`comes back to a record of the ${tab} that was opened`, async ({ page }) => {
      const address = `/search?q=batavia&tab=${tab}&page=2`;
      await page.goto(address);
      await expectResultsLoaded(page);
      const title = titleOf(results(page).nth(7));
      const text = await textOf(title);
      await title.click();
      await expect(page).toHaveURL(/\/hdl:[^?]+\/[a-z]+:/);
      // Until the card is drawn, the list is still on the page: going back then leaves it as it is
      await expect(page.getByTestId('result-page')).toHaveCount(0);

      await page.goBack();

      await expect(page).toHaveURL(address);
      await expect(opened(page)).toHaveCount(1);
      await expect(opened(page)).toHaveText(text);
      await expect(opened(page)).toBeFocused();
      await expectInMiddle(opened(page));
    });
  }

  it('comes back to it from a link to the address of the search, as the viewer can have', async ({ page }) => {
    await openSearch(page);
    const snippet = await snippetFarDown(page);
    const text = await textOf(snippet);
    await openInViewer(page, snippet);
    const address = await page.evaluate(() => (JSON.parse(sessionStorage.getItem('opened-search-result')!) as { search: string }).search);
    expect(address).toBe(search);

    await openSearch(page, address);

    await expect(opened(page)).toHaveText(text);
    await expectInMiddle(opened(page));
  });

  it('opens another search at its top', async ({ page }) => {
    await openSearch(page);
    await openInViewer(page, await snippetFarDown(page));

    await openSearch(page, '/search?q=rijst');

    await expect(opened(page)).toHaveCount(0);
    expect(await page.locator('.site-content').evaluate((scroller) => scroller.scrollTop)).toBe(0);
  });

  it('comes back to it once: not when the list is shown again', async ({ page }) => {
    await openSearch(page);
    await openInViewer(page, await snippetFarDown(page));
    await page.goBack();
    await expectInMiddle(opened(page));

    await page.getByRole('tab', { name: /^Persons / }).click();
    await expect(snippets(page)).toHaveCount(0);
    await page.getByRole('tab', { name: /^Documents / }).click();
    await expect(snippets(page).first()).toBeVisible();

    await expect(opened(page)).toHaveCount(0);
  });
});
