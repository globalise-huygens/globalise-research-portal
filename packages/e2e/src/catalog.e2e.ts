import { expect, test as it, type Page } from '@playwright/test';
import { expectUrlParams, resultTab } from './searchPage.ts';

const describe = it.describe;

// Upstream #387 and draft PR #389: each tile of the catalogue opens the tab of the search that
// lists all records of its type
describe('catalogue', () => {
  const tiles = (page: Page) =>
    page.getByRole('region', { name: 'Dataset types' }).getByRole('link');

  it('links each type to its tab of the search', async ({ page }) => {
    await page.goto('/catalog');
    await expect(tiles(page)).toHaveCount(8);
    const hrefs = Object.fromEntries(await Promise.all((await tiles(page).all()).map(async (tile) =>
      [(await tile.textContent())?.replace(/Browse$/, '').trim(), await tile.getAttribute('href')])));

    expect(hrefs).toMatchObject({
      'Documents': '/search',
      'Persons': '/search?tab=persons',
      'Places': '/search?tab=places',
      'Organisations': '/search?tab=organisations',
      'Polities and rulers': '/search?tab=polities',
      'Ships': '/search?tab=ships',
      'Conversions': '/search?tab=conversions',
      'Thesaurus': '/search?tab=concepts',
    });
  });

  it('opens the tab of the type, with all its records', async ({ page }) => {
    await page.goto('/catalog');
    await tiles(page).filter({ hasText: 'Ships' }).click();

    await expectUrlParams(page, { tab: 'ships' });
    await expect(resultTab(page, 'Ships')).toHaveAttribute('aria-selected', 'true');
  });
});
