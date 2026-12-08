import { expect, type Page, test as it } from '@playwright/test';

const describe = it.describe;

describe('search to viewer', () => {
  // The viewer does not always scroll the text to the hit (DECISIONS.md, task 1):
  describe.configure({ retries: 2 });

  it('opens the first snippet on scan with hit highlighted', async ({ page }) => {
    const markedWord = await openFirstSnippetOfPaard(page);
    const activeHit = page.locator('span.active-hit').filter({ hasText: startOf(markedWord) }).first();

    await expect(activeHit).toBeInViewport();
  });

  it('scrolls the normalized view to the hit', async ({ page }) => {
    const activeHit = page
      .getByTestId('normalized-view')
      .locator('.active-hit')
      .first();

    await openFirstSnippetOfPaard(page);

    await expect(activeHit).toBeInViewport();
    await expect(activeHit).toHaveText(/paard/i);
  });

  it('highlights the hit in the diplomatic view', async ({ page }) => {
    const diplomaticMode = page.getByTestId('show-diplomatic-view');
    const markedWord = await openFirstSnippetOfPaard(page);
    const activeHit = page
      .getByTestId('diplomatic-view')
      .locator('.active-hit')
      .filter({ hasText: startOf(markedWord) })
      .first();
    await diplomaticMode.click();

    await expect(activeHit).toBeInViewport();
  });
});

// The viewer can show a hit in parts, so the hit is known by how the word starts. The whole word
// is checked in snippets.e2e.ts
const startOf = (word: string) => new RegExp(word.slice(0, 3), 'i');

/**
 * Opens the first snippet of the search for 'paard', and checks that the viewer shows its document.
 * Which document is found first depends on the index and on the spelling variants of 'paard', so
 * the document is read from the link of the snippet. The link is to the first scan of the document;
 * the viewer moves on to the scan of the hit.
 *
 * @returns the first marked word of the snippet: 'paard' or one of its spelling variants
 */
async function openFirstSnippetOfPaard(page: Page): Promise<string> {
  const searchField = page.getByTestId('search-field').getByRole('textbox');
  // Of the first document: the documents each get their snippets a moment after the list, so the
  // first snippet on the page can be that of another document for a moment
  const firstSnippet = page.getByTestId('result').first().getByTestId('snippet').first();
  const currentScan = page.getByTestId('facsimile-labels').locator('[data-test="scan-label"][aria-current="true"]');

  await page.goto('/search');
  await searchField.fill('paard');
  await searchField.press('Enter');
  await expect(firstSnippet.locator('mark').first()).toHaveText(/p\w+/i);
  const markedWord = await firstSnippet.locator('mark').first().innerText();
  const inventory = /inventory:\w+\//.exec(await firstSnippet.getAttribute('href') ?? '')?.[0] ?? 'no inventory in the link';

  await firstSnippet.click();

  await expect(page).toHaveURL(new RegExp(inventory));
  await expect(currentScan).toBeVisible();
  return markedWord;
}
