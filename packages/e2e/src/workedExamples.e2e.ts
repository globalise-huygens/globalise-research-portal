import { expect, test as it, type Locator, type Page } from '@playwright/test';
import {
  expectTabsCounted, queryProblems, queryReading, resultDates, results, resultTab, resultTitles, search, snippets, tabCount, tabLabels,
} from './searchPage.ts';

const describe = it.describe;

const marks = (page: Page): Locator => snippets(page).locator('mark');
const toNumber = (count: string) => Number(count.replaceAll(',', ''));

// Types the query in the bar of an empty search page and searches it, as a researcher does
async function searchFromBar(page: Page, query: string) {
  await page.goto('/search');
  await search(page, query);
  await expectTabsCounted(page);
}

// The tabs that show a dash: they can't search the query
async function tabsNotSearched(page: Page): Promise<string[]> {
  const counts = await Promise.all(tabLabels.map(async (label) => [label, await tabCount(page, label)] as const));
  return counts.filter(([, count]) => count === '–').map(([label]) => label);
}

// The years in the date of a result: "4 Mar 1687 – 14 Nov 1687" is 1687 and 1687
const toYears = (date: string) => (date.match(/\d{4}/g) ?? []).map(Number);

/**
 * The worked examples of glob-portal-infomodel#122, section 4: one test each, from the query in
 * the bar to what the proposal says that it opens on (task 12). The two examples with a region
 * (`margin:( … )`, `header:( … )`) are not part of the search (TASKS.md, "Out of scope"); the
 * first of them is here without its region, as task 3 has it.
 */
describe('the worked examples of #122', () => {
  it('payments near Batavia in 1680-1690: documents of those years, with Batavia and the payment marked', async ({ page }) => {
    await searchFromBar(page, '(place:Batavia event:Payment)~5 year:1680-1690');

    await expect(resultTab(page, 'Documents')).toHaveAttribute('aria-selected', 'true');
    await expect(queryReading(page)).toHaveText('Documents with “Batavia” (as a place) within 5 words of a payment, from 1680–1690');
    await expect(results(page)).toHaveCount(10);
    expect(toNumber(await tabCount(page, 'Documents'))).toBeGreaterThan(100);
    // Words near each other are about the text of documents: no other tab searches them
    expect(await tabsNotSearched(page)).toEqual(tabLabels.filter((label) => label !== 'Documents'));

    // Both sides are marked: the place, and the word of the payment next to it
    await expect(marks(page).filter({ hasText: /^batavia$/i }).first()).toBeVisible();
    await expect(marks(page).filter({ hasNotText: /batavia/i }).first()).toBeVisible();
    // Every document has a date that overlaps the years
    const dates = await resultDates(page).allInnerTexts();
    expect(dates).toHaveLength(10);
    for (const date of dates) {
      const years = toYears(date);
      expect(Math.min(...years), date).toBeLessThanOrEqual(1690);
      expect(Math.max(...years), date).toBeGreaterThanOrEqual(1680);
    }
  });

  it('batavia, but not as a place name: documents with the word where it is not tagged as a place', async ({ page }) => {
    await searchFromBar(page, 'batavia NOT IN place:*');

    await expect(resultTab(page, 'Documents')).toHaveAttribute('aria-selected', 'true');
    await expect(queryReading(page)).toHaveText('Documents with “batavia” (not as a place)');
    await expect(results(page)).toHaveCount(10);
    // Fewer documents than have the word at all
    const notAsPlace = toNumber(await tabCount(page, 'Documents'));
    expect(notAsPlace).toBeGreaterThan(1000);
    await expect(marks(page).first()).toBeVisible();
    for (const mark of await marks(page).allInnerTexts()) {
      expect(mark).toMatch(/^batavia$/i);
    }

    await search(page, '"batavia"');
    await expectTabsCounted(page);
    expect(toNumber(await tabCount(page, 'Documents'))).toBeGreaterThan(notAsPlace);
  });

  it('a specific person and everything about him: opens on the documents, and the Persons tab shows the record', async ({ page }) => {
    await searchFromBar(page, 'person:"Hendrick Swaardecroon"');

    await expect(resultTab(page, 'Documents')).toHaveAttribute('aria-selected', 'true');
    await expect(results(page)).toHaveCount(10);
    expect(toNumber(await tabCount(page, 'Documents'))).toBeGreaterThan(50);
    await expect(marks(page).first()).toHaveText(/hendrick|swaardecroon/i);
    expect(await tabCount(page, 'Persons')).toBe('1');

    await resultTab(page, 'Persons').click();

    await expect(results(page)).toHaveCount(1);
    await expect(resultTitles(page)).toHaveText('Hendrick Swaardecroon');
    await expect(results(page).getByRole('link').first()).toHaveAttribute('href', /person:Person_26454$/);
  });

  it('all military occupations: documents, persons and concepts, with the narrower occupations', async ({ page }) => {
    await searchFromBar(page, 'profession:"Military occupations"');

    await expect(resultTab(page, 'Documents')).toHaveAttribute('aria-selected', 'true');
    await expect(results(page)).toHaveCount(10);
    expect(toNumber(await tabCount(page, 'Documents'))).toBeGreaterThan(100_000);
    expect(toNumber(await tabCount(page, 'Persons'))).toBeGreaterThan(100_000);
    expect(toNumber(await tabCount(page, 'Concepts'))).toBeGreaterThan(50);
    expect(await tabCount(page, 'Ships')).toBe('–');
    // No text says "military occupations": what is marked are the occupations below it
    await expect(marks(page).first()).toBeVisible();
    await expect(marks(page).filter({ hasText: /military occupations/i })).toHaveCount(0);

    await resultTab(page, 'Concepts').click();

    await expect(results(page)).toHaveCount(10);
    await resultTab(page, 'Persons').click();
    await expect(results(page)).toHaveCount(10);
  });

  it('a concept that is not annotated in the texts: no documents, and the concept with its definition on the Concepts tab', async ({ page }) => {
    await searchFromBar(page, 'concept:binna');

    await expect(resultTab(page, 'Documents')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('no-results')).toHaveText('No documents found.');
    expect(await tabCount(page, 'Documents')).toBe('0');
    expect(await tabCount(page, 'Concepts')).toBe('1');

    await resultTab(page, 'Concepts').click();

    await expect(resultTitles(page)).toHaveText('binna');
    const concept = results(page).getByRole('link');
    await expect(concept).toHaveAttribute('href', /\/hdl:20\.500\.14722\/thesaurus:77923398-/);

    // Its object card has the definition and the source
    await concept.click();
    await expect(page.getByRole('heading', { name: 'binna' }).first()).toBeVisible();
    await expect(page.getByText(/marriage/i).first()).toBeVisible();
  });

  it('letters from Ternate that mention slaves: each part finds documents, and the query as a whole is searched', async ({ page }) => {
    await searchFromBar(page, 'doctype:letter settlement:Ternate slav*');

    // 24 documents have a document type in the index, none of them from Ternate: the query is
    // read and searched, and says that it finds nothing
    await expect(queryProblems(page)).toHaveCount(0);
    await expect(queryReading(page)).toHaveText('Documents with the document type “letter”, the settlement “Ternate” and words starting with “slav”');
    await expect(page.getByTestId('no-results')).toHaveText('No documents found.');

    await search(page, 'doctype:letter');
    await expect(results(page)).toHaveCount(10);

    await search(page, 'settlement:Ternate slav*');
    await expect(results(page)).toHaveCount(10);
    await expect(marks(page).first()).toHaveText(/^slav/i);
    await expect(results(page).first()).toContainText('Ternate');
  });
});
