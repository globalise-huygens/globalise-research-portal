import { expect, type Page, test as it } from '@playwright/test';

const describe = it.describe;
const beforeEach = it.beforeEach;

const isRecording = process.env.E2E_MOCK_MODE === 'record';

describe('search to viewer', () => {
  beforeEach(async ({ page }, testInfo) => {
    // Browser requests to other hosts, one HAR file per test:
    // 1. E2E_MOCK_MODE=record: Save responses to the HAR file
    // 2. Otherwise: Serve responses from the HAR file, abort unrecorded requests
    await page.routeFromHAR(`${import.meta.dirname}/../fixtures/browser/${testInfo.title.replaceAll(' ', '-')}.har`, {
      url: /^https:\/\//,
      update: isRecording,
      updateContent: 'attach',
      notFound: 'abort',
    });
    // Scan images: skip, the tests only check scan labels, text and hits
    await page.route('**/*', (route) => route.request().resourceType() === 'image' ? route.abort() : route.fallback());
  });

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
  const hitScan = facsimileLabels.getByTestId('scan-label').filter({ hasText: 'Scan791' });

  await page.goto('/search');
  await searchField.fill('paard');
  await searchField.press('Enter');
  await expect(firstSnippet).toContainText(/paard/i);

  await firstSnippet.click();

  await expect(page).toHaveURL(/inventory:1100\/0770/);
  await expect(hitScan).toBeVisible();
  await expect(hitScan).toHaveAttribute('aria-current', 'true');
}
