import { expect, type Page, test as it } from '@playwright/test';

const describe = it.describe;

describe('search to viewer', () => {
  it('finds the scan as first snippet', async ({ page }) => {
    const firstSnippet = page.getByTestId('snippet').first();

    await searchPaard(page);

    await expect(firstSnippet).toHaveAttribute('href', /inventory:10962\/0601/);
  });

  it('opens the first snippet on scan with hit highlighted', async ({ page }) => {
    const activeHit = page
      .locator('span.active-hit')
      .filter({ hasText: /paard/i })
      .first();

    await openFirstSnippetOfPaard(page);

    await expect(activeHit).toBeInViewport();
  });

  it('scrolls the normalized view to the hit', async ({ page }) => {
    const activeHit = page
      .getByTestId('normalized-view')
      .locator('.active-hit')
      .filter({ hasText: /paard/i })
      .first();

    await openFirstSnippetOfPaard(page);

    await expect(activeHit).toBeInViewport();
  });

  it('highlights the hit in the diplomatic view', async ({ page }) => {
    const diplomaticMode = page.getByTestId('show-diplomatic-view');
    const activeHit = page
      .getByTestId('diplomatic-view')
      .locator('.active-hit')
      .filter({ hasText: /paard/i })
      .first();

    await openFirstSnippetOfPaard(page);
    await diplomaticMode.click();

    await expect(activeHit).toBeInViewport();
  });
});

async function openFirstSnippetOfPaard(page: Page) {
  const firstSnippet = page.getByTestId('snippet').first();
  const facsimileLabels = page.getByTestId('facsimile-labels');
  const scan601 = facsimileLabels.getByTestId('scan-label').filter({ hasText: 'Scan601' });

  await searchPaard(page);
  await firstSnippet.click();

  await expect(page).toHaveURL(/inventory:10962\/0601/);
  await expect(scan601).toBeVisible();
  await expect(scan601).toHaveAttribute('aria-current', 'true');
}

async function searchPaard(page: Page) {
  const searchField = page.getByTestId('search-field').getByRole('textbox');
  const firstSnippet = page.getByTestId('snippet').first();

  await page.goto('/search');
  await searchField.fill('"slaan van een vreemd paard"');
  await searchField.press('Enter');
  await expect(firstSnippet).toContainText(/paard/i);
}
