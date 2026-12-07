import { expect, type Page, test as it } from '@playwright/test';

const describe = it.describe;

describe('search to viewer', () => {
  it('opens the first snippet on scan with hit highlighted', async ({ page }) => {
    const activeHit = page.locator('span.active-hit').first();

    await openFirstSnippetOfPaard(page);

    await expect(activeHit).toBeInViewport();
    await expect(activeHit).toHaveText(/paard/i);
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
    const activeHit = page
      .getByTestId('diplomatic-view')
      .locator('.active-hit')
      .first();

    await openFirstSnippetOfPaard(page);
    await diplomaticMode.click();

    await expect(activeHit).toBeInViewport();
    await expect(activeHit).toHaveText(/paard/i);
  });
});

async function openFirstSnippetOfPaard(page: Page) {
  const searchField = page.getByTestId('search-field').getByRole('textbox');
  const firstSnippet = page.getByTestId('snippet').first();
  const facsimileLabels = page.getByTestId('facsimile-labels');
  const scan601 = facsimileLabels.getByTestId('scan-label').filter({ hasText: 'Scan601' });

  await page.goto('/search');
  await searchField.fill('paard');
  await searchField.press('Enter');
  await expect(firstSnippet).toContainText(/paard/i);

  await firstSnippet.click();

  await expect(page).toHaveURL(/inventory:10962\/0601/);
  await expect(scan601).toBeVisible();
  await expect(scan601).toHaveAttribute('aria-current', 'true');
}
