import { expect, test as it, type Locator, type Page } from '@playwright/test';
import { facetValue, queryProblems, results, snippets } from './searchPage.ts';

const describe = it.describe;

const marks = (page: Page): Locator => snippets(page).locator('mark');

async function searchFor(page: Page, query: string, urlParams = '') {
  await page.goto(`/search?q=${encodeURIComponent(query)}${urlParams}`);
}

// How many documents a value of the Archive facet has, with the query and the other filters
async function countOf(archive: Locator): Promise<number> {
  await expect(archive).toContainText(/\d/);
  const [, count] = /([\d,.]+)\s*$/.exec((await archive.innerText()).trim()) ?? [];
  return Number(count.replace(/[,.]/g, ''));
}

// What each kind of pill finds in the documents (task 3). That the marked words fit the query is
// checked on the index itself, in packages/search/src/indices/documents/documentsQuery.live.spec.ts
describe('documents query', () => {
  describe('the worked examples of #122', () => {
    it('finds payments near Batavia in 1680-1690', async ({ page }) => {
      await searchFor(page, '(place:Batavia event:Payment)~5 year:1680-1690');

      await expect(results(page)).toHaveCount(10);
      await expect(marks(page).filter({ hasText: /batavia/i }).first()).toBeVisible();
    });

    it('finds batavia where it is not a place', async ({ page }) => {
      await searchFor(page, 'batavia NOT IN place:*');

      await expect(results(page)).toHaveCount(10);
      await expect(marks(page).first()).toHaveText(/batavia/i);
    });

    it('finds a person by name', async ({ page }) => {
      await searchFor(page, 'person:"Hendrick Swaardecroon"');

      await expect(results(page)).toHaveCount(10);
      await expect(marks(page).first()).toHaveText(/hendrick|swaardecroon/i);
    });

    it('finds an occupation, with its narrower occupations', async ({ page }) => {
      await searchFor(page, 'profession:"Military occupations"');

      await expect(results(page)).toHaveCount(10);
      await expect(marks(page).first()).toBeVisible();
    });

    it('finds letters, and words with a wildcard in documents from Ternate', async ({ page }) => {
      await searchFor(page, 'doctype:letter');
      await expect(results(page)).toHaveCount(10);

      await searchFor(page, 'settlement:Ternate slav*');
      await expect(results(page)).toHaveCount(10);
      await expect(marks(page).first()).toHaveText(/^slav/i);
    });
  });

  it('finds a wildcard at both ends within ten seconds', async ({ page }) => {
    await searchFor(page, '*javaans*');

    await expect(results(page)).toHaveCount(10, { timeout: 10_000 });
    await expect(marks(page).first()).toHaveText(/javaans/i);
  });

  it('says that translations are not searchable yet, instead of failing', async ({ page }) => {
    await searchFor(page, 'translation:((pepper cloves)~5) place:Batavia');

    await expect(queryProblems(page)).toContainText('Translations are not searchable yet.');
    await expect(results(page)).toHaveCount(0);
  });

  it('says how a polity is searched, and finds place mentions with its names', async ({ page }) => {
    await searchFor(page, 'polity:Siam');

    await expect(page.getByRole('status').filter({ hasText: 'Polities' }))
      .toHaveText('Polities aren’t tagged in the text; showing place mentions matching the names of Siam.');
    await expect(results(page)).toHaveCount(10);
    await expect(marks(page).first()).toHaveText(/siam|ayutthaya|thonburi|chakri/i);
  });

  it('says which value is no event or annotation type', async ({ page }) => {
    await searchFor(page, 'event:feest');
    await expect(queryProblems(page)).toContainText('“feest” is not an event type or an event category.');

    await searchFor(page, 'type:constructor');
    await expect(queryProblems(page)).toContainText('“constructor” is not an annotation type.');
  });

  it('says which value a pill can’t take, and finds a pill with a wildcard', async ({ page }) => {
    await searchFor(page, 'settlement:Ternate~1');
    await expect(queryProblems(page)).toContainText('“settlement:” takes a word, a phrase or a word with a wildcard, not “Ternate~1”.');

    await searchFor(page, 'polity:Matar*');
    await expect(page.getByRole('status').filter({ hasText: 'Polities' })).toContainText('the names of Matar*.');
    await expect(marks(page).first()).toHaveText(/mataram/i);
  });

  it('narrows the results and the facets to the years of the date filter', async ({ page }) => {
    const zeeland = facetValue(page, 'Archive', 'Deel II Kamer Zeeland');
    await searchFor(page, 'peper*');
    const inAllYears = await countOf(zeeland);

    await searchFor(page, 'peper*', '&date=1700:1710');
    await expect(results(page)).toHaveCount(10);
    const inTenYears = await countOf(zeeland);

    await searchFor(page, 'peper* year:1700-1710');
    const withYearPill = await countOf(zeeland);

    expect(inTenYears).toBeGreaterThan(0);
    expect(inTenYears).toBeLessThan(inAllYears);
    expect(inTenYears).toBe(withYearPill);
  });

  describe('query expansion', () => {
    const queryExpansion = (page: Page) => page.getByTestId('query-expansion');
    const amsterdam = (page: Page) => facetValue(page, 'Archive', 'Deel I Heren Zeventien');

    it('finds more with the spelling variants of a word, and less when they are deselected', async ({ page }) => {
      await searchFor(page, 'paard');
      await expect(queryExpansion(page)).toContainText('paard');
      const withVariants = await countOf(amsterdam(page));

      await queryExpansion(page).getByRole('button', { name: 'Show variants' }).click();
      await page.getByRole('dialog').getByRole('checkbox', { name: /^paard, \d+ variants$/ }).uncheck({ force: true });
      await page.keyboard.press('Escape');

      await expect.poll(() => countOf(amsterdam(page))).toBeLessThan(withVariants);
      await expect(marks(page).first()).toHaveText(/^paard$/i);
      await expect(queryExpansion(page)).toContainText('paard +0');
    });

    it('searches the words as typed when "Expand words" is off, and with their variants again when it is on', async ({ page }) => {
      await searchFor(page, 'paard');
      await expect(queryExpansion(page)).toContainText(/Also searching variants of paard \+\d+/);
      const withVariants = await countOf(amsterdam(page));

      await queryExpansion(page).getByRole('checkbox', { name: 'Expand words' }).uncheck({ force: true });

      await expect(queryExpansion(page)).toContainText('Off: only the words as typed are searched.');
      await expect(queryExpansion(page).getByRole('button', { name: 'Show variants' })).toHaveCount(0);
      await expect.poll(() => countOf(amsterdam(page))).toBeLessThan(withVariants);

      await queryExpansion(page).getByRole('checkbox', { name: 'Expand words' }).check({ force: true });

      await expect.poll(() => countOf(amsterdam(page))).toBe(withVariants);
    });

    it('marks spelling variants in the snippets', async ({ page }) => {
      await searchFor(page, 'paard');

      await expect(results(page)).toHaveCount(10);
      await expect(marks(page).filter({ hasText: /^(?!paard$)p\w+/i }).first()).toBeVisible();
    });

    it('has no variants for a pill, a wildcard or either side of NOT IN', async ({ page }) => {
      for (const query of ['place:batavia', 'paar*', 'batavia NOT IN place']) {
        await searchFor(page, query);
        await expect(results(page)).toHaveCount(10);
        await expect(queryExpansion(page)).toHaveCount(0);
      }
    });
  });
});
