import { expect, test as it } from '@playwright/test';

const describe = it.describe;

describe('search to viewer', () => {
  it('opens the first snippet on scan with hit highlighted', async ({ page }) => {
    const searchField = page.getByTestId('search-field').getByRole('textbox');
    const firstSnippet = page.getByTestId('snippet').first();
    const facsimileLabels = page.getByTestId('facsimile-labels');
    const scan601 = facsimileLabels.getByTestId('scan-label').filter({ hasText: 'Scan601' });
    const activeHit = page.locator('span.active-hit').first();

    await page.goto('/search');
    await searchField.fill('paard');
    await searchField.press('Enter');
    await expect(firstSnippet).toContainText(/paard/i);

    await firstSnippet.click();

    await expect(page).toHaveURL(/inventory:10962\/0601/);
    await expect(scan601).toBeVisible();
    await expect(scan601).toHaveAttribute('aria-current', 'true');
    await expect(activeHit).toBeInViewport();
    await expect(activeHit).toHaveText(/paard/i);
  });
});
