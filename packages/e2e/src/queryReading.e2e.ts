import { expect, test as it } from '@playwright/test';
import {
  expectTabsCounted, expectUrlParams, queryProblems, queryReading, resultTab, resultTabs, search, searchField,
} from './searchPage.ts';

const describe = it.describe;

const example = '(place:Batavia event:Payment)~5 year:1680-1690';
const exampleReading = 'Documents with “Batavia” (as a place) within 5 words of a payment, from 1680–1690';

// The line of task 10: the query of the bar in a sentence (glob-portal-infomodel#122, section 2.3).
describe('reading of the query', () => {
  it('reads the query of the page back in one line under the bar', async ({ page }) => {
    await page.goto(`/search?q=${encodeURIComponent(example)}`);

    await expect(queryReading(page)).toHaveText(exampleReading);

    const bar = (await page.getByTestId('search-field').boundingBox())!;
    const line = (await queryReading(page).boundingBox())!;
    const tabs = (await resultTabs(page).boundingBox())!;
    expect(line.y).toBeGreaterThanOrEqual(bar.y + bar.height);
    expect(line.y + line.height).toBeLessThanOrEqual(tabs.y);
    // One line of text
    expect(line.height).toBeLessThan(40);
  });

  it('follows what is typed, before it is searched', async ({ page }) => {
    await page.goto('/search');
    await expect(searchField(page)).toBeVisible();
    await expect(queryReading(page)).toBeHidden();

    await searchField(page).click();
    await page.keyboard.type('peper NOT nagelen');

    await expect(queryReading(page)).toHaveText('Documents with “peper”, but not “nagelen”');
    await expectUrlParams(page, { q: null });

    await page.keyboard.type(' person:jan pietersz');

    // Only "jan" is the person: the line shows how the bar split the query
    await expect(queryReading(page)).toHaveText('Documents with “peper”, “jan” (as a person) and “pietersz”, but not “nagelen”');
  });

  it('reads a picked suggestion as its record, and a typed value as the words of a mention', async ({ page }) => {
    await page.goto(`/search?q=${encodeURIComponent('@{place|place%3AGLOB2_894|Jakarta} place:batavia')}`);

    await expect(queryReading(page)).toHaveText('Documents with the place “Jakarta” and “batavia” (as a place)');
  });

  it('has no reading for a query with an error, and reads the query again when it is corrected', async ({ page }) => {
    await page.goto('/search');
    await search(page, '(peper OR nagelen');

    await expect(queryProblems(page)).toContainText('This bracket is not closed.');
    await expect(queryReading(page)).toBeHidden();

    await searchField(page).press('End');
    await page.keyboard.type(') Banda');

    await expect(queryReading(page)).toHaveText('Documents with (“peper” or “nagelen”) and “Banda”');
    await expect(queryProblems(page)).toBeHidden();
  });

  it('goes with an emptied bar', async ({ page }) => {
    await page.goto('/search?q=peper');
    await expect(queryReading(page)).toHaveText('Documents with “peper”');

    await page.getByRole('button', { name: 'Clear search' }).click();

    await expect(queryReading(page)).toBeHidden();
  });

  it('follows the query of the page when the user goes back', async ({ page }) => {
    await page.goto('/search?q=peper');
    await search(page, 'ship:*');
    await expect(queryReading(page)).toHaveText('Documents with any ship');

    await page.goBack();

    await expect(queryReading(page)).toHaveText('Documents with “peper”');
  });

  it('is for the documents: another tab has no reading, and the page stays where it is', async ({ page }) => {
    await page.goto('/search?q=person%3Aadriaan');
    await expectTabsCounted(page);
    await expect(queryReading(page)).toHaveText('Documents with “adriaan” (as a person)');
    const before = (await resultTabs(page).boundingBox())!;

    await resultTab(page, 'Persons').click();

    await expectUrlParams(page, { tab: 'persons' });
    await expect(queryReading(page)).toBeHidden();
    expect((await resultTabs(page).boundingBox())!.y).toBe(before.y);

    await resultTab(page, 'Documents').click();

    await expect(queryReading(page)).toHaveText('Documents with “adriaan” (as a person)');
    expect((await resultTabs(page).boundingBox())!.y).toBe(before.y);
  });

  it('is what the search bar is described by', async ({ page }) => {
    await page.goto('/search?q=peper');

    await expect(searchField(page)).toHaveAccessibleDescription('Documents with “peper”');
  });

  describe('on a phone', () => {
    it.use({ viewport: { width: 390, height: 844 } });

    it('wraps to the width of the screen', async ({ page }) => {
      await page.goto(`/search?q=${encodeURIComponent(example)}`);

      await expect(queryReading(page)).toHaveText(exampleReading);
      const line = (await queryReading(page).boundingBox())!;
      expect(line.x).toBeGreaterThanOrEqual(0);
      expect(line.x + line.width).toBeLessThanOrEqual(390);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
  });
});
