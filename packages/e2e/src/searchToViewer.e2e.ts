import { expect, test as it } from '@playwright/test';

const describe = it.describe;

describe('search to viewer', () => {
  it('opens the first snippet of paard on scan 601', async ({ page }) => {
    const searchField = page.getByTestId('search-field').getByRole('textbox');
    const queryExpansion = page.getByTestId('query-expansion');
    const firstSnippet = page.getByTestId('snippet').first();
    const facsimileLabels = page.getByTestId('facsimile-labels');
    const scan601 = facsimileLabels.getByTestId('scan-label').filter({ hasText: 'Scan601' });

    await page.goto('/search');
    await searchField.fill('paard');
    await searchField.press('Enter');
    await expect(queryExpansion).toContainText('paard');

    await firstSnippet.click();

    await expect(page).toHaveURL(/inventory:10962\/0601/);
    await expect(scan601).toHaveAttribute('aria-current', 'true');
  });
});
