import { expect, test as it, type Page } from '@playwright/test';
import {
  addToSearch,
  expectResultsLoaded,
  expectTabsCounted,
  expectUrlParams,
  facet,
  facetCount,
  facetHeadings,
  facetSearch,
  facetValue,
  facetValueLabels,
  facetValues,
  isServerFunction,
  pills,
  resultRange,
  resultTab,
  results,
  searchField,
  selectedFilters,
  tabCount,
  tick,
} from './searchPage.ts';

const describe = it.describe;

const toNumber = (count: string) => Number(count.replaceAll(',', ''));

// How many results the open tab has, as the line above the list says: "1–10 of 92 ships"
async function resultTotal(page: Page): Promise<number> {
  await expectResultsLoaded(page);
  const [, total] = /(?:of )?([\d,]+) \w+/.exec((await resultRange(page).innerText()).replace(/^[\d,]+–[\d,]+ /, '')) ?? [];
  return toNumber(total);
}

// Opens a search and waits until the page is ready to be used. The facets come with the page
// from the server; a click before the browser has taken the page over is lost. The counts of the
// tabs are asked by the browser, so they are the sign that it has
async function open(page: Page, path: string) {
  await page.goto(path);
  await expectTabsCounted(page);
}

// The count of a tab once the tabs show the counts of the search in the url
async function countedTab(page: Page, label: string): Promise<number> {
  await expectTabsCounted(page);
  return toNumber(await tabCount(page, label));
}

// The facets of each tab, in their order (fields/facets.ts; DECISIONS.md lists the ones that are left out)
const facetsOfTabs = {
  documents: ['Date', 'Archive', 'Document type'],
  persons: ['Date', 'Place', 'Occupation', 'Status', 'Ethno-religious appellation', 'Relation', 'Polity'],
  places: ['Place type', 'Part of'],
  ships: ['Date', 'Place', 'Ship type', 'Owner', 'Departure', 'Arrival'],
  organisations: ['Date', 'Place'],
  polities: ['Date', 'Place', 'Polity type', 'Dynasty type', 'Dynasty', 'Ruler'],
  concepts: ['Concept scheme', 'Collection'],
  conversions: ['Date', 'Place', 'Unit', 'Commodity'],
};

// An id of the index, which a facet must not show: an address, or the placeholder label of a person
const looksLikeId = /https?:|Identified by|^[0-9a-f]{8}-[0-9a-f]{4}/;

describe('facets', () => {
  describe('per tab', () => {
    for (const [tab, labels] of Object.entries(facetsOfTabs)) {
      it(`shows the facets of the ${tab}, each with values`, async ({ page }) => {
        await open(page, `/search?tab=${tab}`);

        await expect(facetHeadings(page)).toHaveText(labels);
        for (const label of labels.filter((label) => label !== 'Date')) {
          await expect(facetValues(page, label).first(), label).toBeVisible();
          await expect(facetValues(page, label).first().getByLabel('Amount of results'), label).toHaveText(/\d/);
        }
      });
    }

    it('shows the values of every facet by their labels, not by the ids that the index holds', async ({ page }) => {
      const idFacets = { ships: ['Place', 'Ship type', 'Owner', 'Departure', 'Arrival'], polities: ['Place', 'Ruler'], persons: ['Place', 'Occupation'] };
      for (const [tab, labels] of Object.entries(idFacets)) {
        await open(page, `/search?tab=${tab}`);
        for (const label of labels) {
          const shown = await facetValueLabels(page, label);
          expect(shown.length, `${tab}: ${label}`).toBeGreaterThan(0);
          expect(shown.filter((value) => looksLikeId.test(value)), `${tab}: ${label}`).toEqual([]);
        }
      }
    });

    it('names the owners of ships and the rulers of polities: an organisation by its label, a person by a name', async ({ page }) => {
      await open(page, '/search?tab=ships');
      await expect(facetValue(page, 'Owner', 'The Dutch East India Company')).toBeVisible();

      await open(page, '/search?tab=polities&q=Bone');
      await facetSearch(page).fill('palakka');
      await expect(facet(page, 'Ruler').getByRole('row', { name: 'Arung Palakka', exact: true })).toBeVisible();
    });

    it('lists ten values, and more on request, with how many there are', async ({ page }) => {
      await open(page, '/search?tab=ships');
      const more = facet(page, 'Ship type').getByTestId('facet-more');

      await expect(facetValues(page, 'Ship type')).toHaveCount(10);
      await expect(more).toContainText(/^10 of \d+/);

      await more.getByRole('button', { name: 'Show more' }).click();
      await expect(more).toContainText(/^40 of \d+/);
      // The list draws the rows that are near the window, so not all forty are on the page at once
      expect(await facetValues(page, 'Ship type').count()).toBeGreaterThan(10);
      await more.scrollIntoViewIfNeeded();
      await expect(facetValues(page, 'Ship type').last()).toHaveAttribute('aria-posinset', '40');

      // The list gets shorter; it stays on the screen, and the keyboard goes on from "Show more"
      await more.getByRole('button', { name: 'Show fewer' }).click();
      await expect(facetValues(page, 'Ship type')).toHaveCount(10);
      await expect(facetValues(page, 'Ship type').first()).toBeInViewport();
      await expect(more.getByRole('button', { name: 'Show more' })).toBeFocused();
    });

    it('shows the concept schemes of the thesaurus by their names, and filters the concepts by one', async ({ page }) => {
      await open(page, '/search?tab=concepts');
      const occupations = facetValue(page, 'Concept scheme', 'Occupations');
      const inScheme = await facetCount(occupations);

      await tick(occupations);

      await expect(selectedFilters(page)).toContainText('Concept scheme: Occupations');
      expect(await resultTotal(page)).toBe(inScheme);
      await expectUrlParams(page, { 'concepts.scheme': 'https://id.globalise.nl/hdl:20.500.14722/thesaurus:225cef07-5b8e-4a8b-a141-2471a0cffce8' });
    });

    it('says so when a facet has no values for the results', async ({ page }) => {
      await open(page, '/search?tab=polities&q=xyzzyplugh');

      await expect(facet(page, 'Polity type').getByTestId('no-facet-values')).toHaveText('No values for these results.');
    });

    it('shows a facet that could not be loaded as a message, and loads it again', async ({ page }) => {
      let isFailing = true;
      await page.route((url) => isServerFunction(url.href, 'termsFacetItems'), (route) => (isFailing ? route.abort() : route.continue()));
      await open(page, '/search?tab=ships');
      const message = facet(page, 'Ship type').getByRole('alert');
      await expect(message).toContainText('This filter could not be loaded.');
      // The rest of the page is there
      await expect(results(page)).toHaveCount(10);

      isFailing = false;
      await message.getByRole('button', { name: 'Try again' }).click();

      await expect(facetValues(page, 'Ship type').first()).toBeVisible();
    });
  });

  describe('counts and selections', () => {
    it('counts a value for the query and the other facets; values of one facet add up, facets narrow down', async ({ page }) => {
      await open(page, '/search?tab=ships');
      const sloop = facetValue(page, 'Ship type', 'sloop');
      const pankor = facetValue(page, 'Ship type', 'pankor');
      const sloops = await facetCount(sloop);
      const pankors = await facetCount(pankor);

      // One value: as many results as the facet said
      await tick(sloop);
      expect(await resultTotal(page)).toBe(sloops);
      // The other values of the facet keep their count: they are alternatives
      expect(await facetCount(pankor)).toBe(pankors);

      // A second value of the same facet: either of them
      await tick(pankor);
      await expect.poll(() => resultTotal(page)).toBeGreaterThan(Math.max(sloops, pankors));
      const either = await resultTotal(page);
      expect(either).toBeLessThanOrEqual(sloops + pankors);

      // A value of another facet is counted with the selection of this one, and narrows it down.
      // Once ticked it stays the first of its list
      const place = facetValues(page, 'Place').first();
      const inPlace = await facetCount(place);
      expect(inPlace).toBeLessThan(either);
      await tick(place);
      await expect.poll(() => resultTotal(page)).toBe(inPlace);
      expect(await countedTab(page, 'Ships')).toBe(inPlace);
    });

    it('counts the values for the query', async ({ page }) => {
      await open(page, '/search?tab=ships&q=batavia');
      const [type] = await facetValueLabels(page, 'Ship type');
      const forQuery = await facetCount(facetValues(page, 'Ship type').first());

      await open(page, '/search?tab=ships');
      // The same type among all ships, which may not be one of their first ten
      await facetSearch(page).fill(type);

      expect(forQuery).toBeGreaterThan(0);
      expect(await facetCount(facet(page, 'Ship type').getByRole('row', { name: type, exact: true }))).toBeGreaterThan(forQuery);
    });

    it('remembers the selection of each tab, and shows the chips of the open tab only', async ({ page }) => {
      await open(page, '/search?tab=ships');
      await tick(facetValue(page, 'Ship type', 'sloop'));
      await expect(selectedFilters(page)).toContainText('Ship type: sloop');

      await resultTab(page, 'Persons').click();
      await expect(selectedFilters(page)).toHaveCount(0);
      await tick(facetValue(page, 'Occupation', 'soldier'));
      await expect(selectedFilters(page)).toContainText('Occupation: soldier');
      await expect(selectedFilters(page)).not.toContainText('sloop');

      await resultTab(page, 'Ships').click();
      await expect(selectedFilters(page)).toContainText('Ship type: sloop');
      await expect(selectedFilters(page)).not.toContainText('soldier');
      await expect(facetValue(page, 'Ship type', 'sloop').getByRole('checkbox')).toBeChecked();
      // Both are in the url, each under its own tab
      const params = new URL(page.url()).searchParams;
      expect(params.get('ships.type')).toContain('thesaurus:');
      expect(params.get('persons.occupation')).toContain('thesaurus:');
    });

    it('removes a value with its chip', async ({ page }) => {
      await open(page, '/search?tab=ships');
      const all = await resultTotal(page);
      await tick(facetValue(page, 'Ship type', 'sloop'));
      await expect(selectedFilters(page)).toContainText('Ship type: sloop');

      await selectedFilters(page).getByRole('button', { name: /remove/ }).click();

      await expect(selectedFilters(page)).toHaveCount(0);
      await expect(facetValue(page, 'Ship type', 'sloop').getByRole('checkbox')).not.toBeChecked();
      expect(await resultTotal(page)).toBe(all);
    });

    it('labels the chip of a value from a link, also when its facet does not list the value', async ({ page }) => {
      await open(page, '/search?tab=ships');
      const fluyt = facetValue(page, 'Ship type', 'fluyt');
      await tick(fluyt);
      await expect(selectedFilters(page)).toContainText('Ship type: fluyt');
      const link = page.url();

      await open(page, `${link}&q=xyzzyplugh`);

      // No ship has that name, so the value has no results: it is still listed, ticked, and labelled
      await expect(selectedFilters(page)).toContainText('Ship type: fluyt');
      await expect(fluyt.getByRole('checkbox')).toBeChecked();
      expect(await facetCount(fluyt)).toBe(0);
    });
  });

  describe('the date', () => {
    const datedTabs = ['Documents', 'Persons', 'Ships', 'Organisations', 'Polities & rulers', 'Conversions'];
    const tabKeys: Record<string, string> = { 'Polities & rulers': 'polities' };
    const toKey = (label: string) => tabKeys[label] ?? label.toLowerCase();

    it('filters every tab that has dates, as year: does', async ({ page }) => {
      await open(page, '/search');
      const all = Object.fromEntries(await Promise.all(datedTabs.map(async (tab) => [tab, await countedTab(page, tab)] as const)));

      await open(page, '/search?date=1700:1710');
      const filtered = Object.fromEntries(await Promise.all(datedTabs.map(async (tab) => [tab, await countedTab(page, tab)] as const)));

      await open(page, '/search?q=year:1700-1710');
      for (const tab of datedTabs) {
        expect(filtered[tab], tab).toBeGreaterThan(0);
        expect(filtered[tab], tab).toBeLessThan(all[tab]);
        expect(filtered[tab], tab).toBe(await countedTab(page, tab));
      }
    });

    it('carries the selected period over to every tab with dates, and shows it on none of the others', async ({ page }) => {
      await open(page, '/search?date=1700:1710');

      for (const tab of datedTabs) {
        await resultTab(page, tab).click();
        await expect(selectedFilters(page), tab).toContainText('Date: 1700–1710');
        await expect(facet(page, 'Date').getByRole('textbox', { name: 'From' }), tab).toHaveValue('1700');
        expect(await resultTotal(page), tab).toBe(await countedTab(page, tab));
        await expectUrlParams(page, { date: '1700:1710', tab: tab === 'Documents' ? null : toKey(tab) });
      }
      for (const tab of ['Places', 'Concepts']) {
        await resultTab(page, tab).click();
        await expect(selectedFilters(page), tab).toHaveCount(0);
        await expect(facet(page, 'Date'), tab).toHaveCount(0);
      }
    });

    it('shows the results per 25 years, for the search', async ({ page }) => {
      await open(page, '/search?tab=ships');
      const bars = facet(page, 'Date').locator('svg g[role="button"]');

      await expect(bars).toHaveCount(8);
      await expect(facet(page, 'Date').getByRole('textbox', { name: 'From' })).toHaveValue('1600');
      await expect(facet(page, 'Date').getByRole('textbox', { name: 'To' })).toHaveValue('1799');
      await bars.nth(4).focus();
      await expect(page.getByRole('tooltip')).toContainText('1700 - 1724');
      await expect(page.getByRole('tooltip')).toContainText(/[\d,]+ results?/);
    });

    it('is no filter for all years, and goes back to all years when its chip is removed', async ({ page }) => {
      await open(page, '/search?tab=ships&date=1700:1710');
      const from = facet(page, 'Date').getByRole('textbox', { name: 'From' });
      const to = facet(page, 'Date').getByRole('textbox', { name: 'To' });
      await expect(from).toHaveValue('1700');

      await selectedFilters(page).getByRole('button', { name: /remove/ }).click();
      await expect(from).toHaveValue('1600');
      await expect(to).toHaveValue('1799');
      await expectUrlParams(page, { date: null });

      await to.fill('1650');
      await to.press('Enter');
      await expectUrlParams(page, { date: '1600:1650' });
      await to.fill('1799');
      await to.press('Enter');
      await expectUrlParams(page, { date: null });
    });

    it('adds the years of a link that are outside the slider as they are, and takes the filter away', async ({ page }) => {
      // The slider went to 1899 before, so there are such links
      await open(page, '/search?date=1750:1850');
      await expect(selectedFilters(page)).toContainText('Date: 1750–1850');
      await expect(facet(page, 'Date').getByRole('textbox', { name: 'To' })).toHaveValue('1799');
      const add = facet(page, 'Date').getByTestId('add-to-search');
      await expect(add).toContainText('Add 1750–1850 to the search');

      await add.click();

      await expectUrlParams(page, { q: 'year:1750-1850', date: null });
      await expect(selectedFilters(page)).toHaveCount(0);
    });

    it('keeps the period when a year is emptied', async ({ page }) => {
      await open(page, '/search?tab=ships&date=1700:1710');
      const from = facet(page, 'Date').getByRole('textbox', { name: 'From' });

      await from.fill('');
      await from.press('Tab');

      await expect(from).toHaveValue('1700');
      await expectUrlParams(page, { date: '1700:1710' });
    });
  });

  describe('add to search', () => {
    it('writes a value in the search bar as a pill, takes it out of the facet, and finds the same', async ({ page }) => {
      await open(page, '/search?tab=ships');
      const sloop = facetValue(page, 'Ship type', 'sloop');
      const sloops = await facetCount(sloop);
      await tick(sloop);
      await expect(selectedFilters(page)).toContainText('Ship type: sloop');

      await addToSearch(sloop).click();

      await expect(pills(page)).toHaveText([/sloop/]);
      await expect(selectedFilters(page)).toHaveCount(0);
      await expectUrlParams(page, { 'ships.type': null, 'tab': 'ships' });
      expect(new URL(page.url()).searchParams.get('q')).toMatch(/^@\{concept\|.*thesaurus.*\|sloop\}$/);
      expect(await resultTotal(page)).toBe(sloops);
      expect(await countedTab(page, 'Ships')).toBe(sloops);
      // The value itself is still in the list, and not ticked
      await expect(facetValue(page, 'Ship type', 'sloop').getByRole('checkbox')).not.toBeChecked();
    });

    it('finds as many as the number behind the value, also when another value of the facet is ticked', async ({ page }) => {
      await open(page, '/search?tab=ships');
      await tick(facetValue(page, 'Ship type', 'sloop'));
      await expect(selectedFilters(page)).toContainText('Ship type: sloop');
      // Values of one facet are alternatives: the others keep their number
      const pankor = facetValue(page, 'Ship type', 'pankor');
      const pankors = await facetCount(pankor);

      await addToSearch(pankor).click();

      // The selection of the facet goes; with the sloops still ticked, a ship would have to be both
      await expect(pills(page)).toHaveText([/pankor/]);
      await expect(selectedFilters(page)).toHaveCount(0);
      await expectUrlParams(page, { 'ships.type': null });
      expect(await resultTotal(page)).toBe(pankors);
    });

    it('adds a document type below another as the concept that it is', async ({ page }) => {
      await open(page, '/search');
      const top = facetValues(page, 'Document type').first();
      await top.getByRole('button', { name: /expand|open|collapse/i }).or(top.locator('button[slot="chevron"]')).first().click();
      const below = facetValues(page, 'Document type').nth(1);
      await expect(below).toHaveAttribute('aria-level', '2');
      const documents = await facetCount(below);

      await addToSearch(below).click();

      // The id of the pill is the concept, not the path to it, so the Concepts tab knows it too
      expect(new URL(page.url()).searchParams.get('q')).toMatch(/^@\{doctype\|[0-9a-f-]{36}\|/);
      expect(await resultTotal(page)).toBe(documents);
      expect(await countedTab(page, 'Concepts')).toBeGreaterThan(0);
    });

    it('adds to the query that is there, and goes back to it with the back button', async ({ page }) => {
      await open(page, '/search?tab=persons&q=jan');
      const soldier = facetValue(page, 'Occupation', 'soldier');
      const soldiers = await facetCount(soldier);

      await addToSearch(soldier).click();

      await expect(pills(page)).toHaveText([/soldier/]);
      await expect(searchField(page)).toContainText('jan');
      expect(new URL(page.url()).searchParams.get('q')).toMatch(/^jan @\{profession\|/);
      // The pill also finds the occupations below it, so at least as many
      expect(await resultTotal(page)).toBeGreaterThanOrEqual(soldiers);

      await page.goBack();
      await expectUrlParams(page, { q: 'jan' });
      await expect(pills(page)).toHaveCount(0);
    });

    it('writes each kind of value as its own field: a status, a document type, a place, a name, the years', async ({ page }) => {
      const query = () => new URL(page.url()).searchParams.get('q');

      await open(page, '/search?tab=persons');
      await addToSearch(facetValues(page, 'Status').first()).click();
      await expect.poll(query).toMatch(/^@\{status\|/);

      await open(page, '/search');
      await addToSearch(facetValues(page, 'Document type').first()).click();
      await expect.poll(query).toMatch(/^@\{doctype\|/);
      await expect(results(page).first()).toBeVisible();

      await open(page, '/search?tab=conversions');
      await addToSearch(facetValues(page, 'Place').first()).click();
      await expect.poll(query).toMatch(/^@\{place\|/);
      await expect(results(page).first()).toBeVisible();

      await open(page, '/search?tab=persons');
      await addToSearch(facetValue(page, 'Polity', 'Laos')).click();
      await expect.poll(query).toBe('polity:Laos');
      await expect(results(page).first()).toBeVisible();

      await open(page, '/search?tab=ships&date=1700:1710');
      const inYears = await resultTotal(page);
      await facet(page, 'Date').getByTestId('add-to-search').click();
      await expect.poll(query).toBe('year:1700-1710');
      await expectUrlParams(page, { date: null });
      await expect(selectedFilters(page)).toHaveCount(0);
      expect(await resultTotal(page)).toBe(inYears);
    });

    it('adds a part of the archive, and finds the documents in it', async ({ page }) => {
      await open(page, '/search?q=paard');
      const zeeland = facetValue(page, 'Archive', 'Deel II Kamer Zeeland');
      const inZeeland = await facetCount(zeeland);

      await addToSearch(zeeland).click();

      await expect(pills(page)).toHaveText([/Deel II Kamer Zeeland/]);
      expect(await resultTotal(page)).toBe(inZeeland);
    });

    it('adds an owner as an organisation or as a person, whichever it is, and a ruler as a person', async ({ page }) => {
      const query = () => new URL(page.url()).searchParams.get('q');

      await open(page, '/search?tab=ships');
      const company = facetValue(page, 'Owner', 'The Dutch East India Company');
      const owned = await facetCount(company);
      await addToSearch(company).click();
      await expect.poll(query).toMatch(/^@\{organisation\|/);
      expect(await resultTotal(page)).toBe(owned);

      await open(page, '/search?tab=ships');
      await facetSearch(page).fill('todalima');
      const person = facet(page, 'Owner').getByRole('row', { name: 'Todalima', exact: true });
      const ownedByPerson = await facetCount(person);
      await addToSearch(person).click();
      await expect.poll(query).toMatch(/^@\{person\|/);
      expect(await resultTotal(page)).toBe(ownedByPerson);

      // Three polities are called Bone or have it in a name; one of them had this ruler
      await open(page, '/search?tab=polities&q=Bone');
      const all = await resultTotal(page);
      await facetSearch(page).fill('palakka');
      const ruler = facet(page, 'Ruler').getByRole('row', { name: 'Arung Palakka', exact: true });
      const ruled = await facetCount(ruler);
      await addToSearch(ruler).click();
      await expect.poll(query).toMatch(/^Bone @\{person\|/);
      expect(ruled).toBeLessThan(all);
      expect(await resultTotal(page)).toBe(ruled);
    });

    it('has a "+" on every value that the query language has a field for, and on no other', async ({ page }) => {
      const withoutPill = { places: ['Part of'], concepts: ['Concept scheme', 'Collection'] };
      for (const [tab, labels] of Object.entries(facetsOfTabs)) {
        await open(page, `/search?tab=${tab}`);
        for (const label of labels.filter((label) => label !== 'Date')) {
          const hasPill = !(withoutPill as Record<string, string[]>)[tab]?.includes(label);
          await expect(facetValues(page, label).first(), `${tab}: ${label}`).toBeVisible();
          await expect(addToSearch(facetValues(page, label).first()), `${tab}: ${label}`).toHaveCount(hasPill ? 1 : 0);
        }
      }
    });
  });

  describe('the search field above the facets', () => {
    it('searches the values of all facets of the tab at once', async ({ page }) => {
      await open(page, '/search?tab=ships');
      await expect(facetValues(page, 'Place')).toHaveCount(10);

      await facetSearch(page).fill('texel');

      for (const label of ['Place', 'Departure', 'Arrival']) {
        await expect(facetValues(page, label), label).toHaveText([/Texel/]);
      }
      await expect(facet(page, 'Ship type').getByTestId('no-facet-values')).toHaveText('No values with “texel”.');
      await expect(facet(page, 'Owner').getByTestId('no-facet-values')).toBeVisible();
      // The date has no values to search
      await expect(facet(page, 'Date').getByRole('textbox', { name: 'From' })).toBeVisible();

      await page.getByRole('button', { name: 'Clear the search of the filters' }).click();
      await expect(facetValues(page, 'Place')).toHaveCount(10);
      await expect(facetValues(page, 'Ship type')).toHaveCount(10);
    });

    it('finds a value by another of its names, and shows that name with it', async ({ page }) => {
      await open(page, '/search?tab=ships');

      // The record of Batavia has the label Jakarta
      await facetSearch(page).fill('batavia');

      const jakarta = facetValue(page, 'Place', 'Jakarta');
      await expect(jakarta).toBeVisible();
      await expect(jakarta.getByTestId('also-named')).toHaveText('Batavia');
    });

    it('finds a value that the list did not show, and the value can be ticked', async ({ page }) => {
      await open(page, '/search?tab=persons');
      await expect(facetValue(page, 'Occupation', 'bookkeeper')).toHaveCount(0);

      await facetSearch(page).fill('bookkeeper');
      const bookkeeper = facetValues(page, 'Occupation').filter({ hasText: /^bookkeeper/ }).first();
      await expect(bookkeeper).toBeVisible();
      const bookkeepers = await facetCount(bookkeeper);
      await tick(bookkeeper);

      await expect(selectedFilters(page)).toContainText('Occupation: bookkeeper');
      expect(await resultTotal(page)).toBe(bookkeepers);
    });

    it('keeps what was ticked before, when a value that was searched for is ticked', async ({ page }) => {
      await open(page, '/search?tab=ships');
      await tick(facetValue(page, 'Place', 'Makassar'));
      await expect(selectedFilters(page)).toContainText('Place: Makassar');

      await facetSearch(page).fill('texel');
      // What is ticked stays at the top of its list, also when it does not have the text
      await expect(facetValues(page, 'Place')).toHaveText([/Makassar/, /Texel/]);
      await tick(facetValue(page, 'Place', 'Texel'));

      await expect(selectedFilters(page)).toContainText('Place: Makassar');
      await expect(selectedFilters(page)).toContainText('Place: Texel');
    });

    it('searches the archive tree, and opens it down to what was found', async ({ page }) => {
      await open(page, '/search');
      await expect(facetValues(page, 'Archive')).toHaveCount(2);

      await facetSearch(page).fill('ceylon');

      await expect(facetValues(page, 'Archive').filter({ hasText: /ceylon/i }).first()).toBeVisible();
      expect(await facetValues(page, 'Archive').count()).toBeGreaterThan(2);
      await expect(facetValue(page, 'Archive', 'Deel II Kamer Zeeland')).toHaveCount(0);
    });

    it('opens a searched tree down to what was found, lets it be closed, and closes it when the field is emptied', async ({ page }) => {
      await open(page, '/search');
      await facetSearch(page).fill('ceylon');
      const rows = facetValues(page, 'Archive');
      const first = rows.first();
      // The levels on the way to what was found are open
      await expect(first).toHaveAttribute('aria-expanded', 'true');
      await expect(rows.nth(1)).toHaveAttribute('aria-level', '2');

      // The arrow of a level closes it, as in a tree that is not searched
      await first.locator('button[slot="chevron"]').click();
      await expect(first).toHaveAttribute('aria-expanded', 'false');
      await expect(rows.nth(1)).toHaveAttribute('aria-level', '1');

      await page.getByRole('button', { name: 'Clear the search of the filters' }).click();
      await expect(rows).toHaveCount(2);
      await expect(rows.nth(1)).toHaveAttribute('aria-expanded', 'false');
    });

    it('starts empty on another tab', async ({ page }) => {
      await open(page, '/search?tab=ships');
      await facetSearch(page).fill('texel');
      await expect(facetValues(page, 'Place')).toHaveCount(1);

      await resultTab(page, 'Persons').click();

      await expect(facetSearch(page)).toHaveValue('');
      await expect(facetValues(page, 'Occupation')).toHaveCount(10);
    });
  });

  describe('on a phone-width screen', () => {
    it.use({ viewport: { width: 390, height: 760 } });

    it('has the facets and their search field behind the Filters button, and labels the chips without them', async ({ page }) => {
      await open(page, '/search?tab=ships');
      await page.getByRole('button', { name: 'Open filters' }).click();
      const filters = page.getByRole('dialog');
      await expect(filters.getByTestId('facet').locator('> button[slot="trigger"]')).toHaveText(facetsOfTabs.ships);

      await filters.getByRole('searchbox').fill('sloop');
      await tick(filters.getByRole('row', { name: 'sloop' }).first());
      await filters.getByRole('button', { name: 'Close filters' }).click();

      await expect(selectedFilters(page)).toContainText('Ship type: sloop');
      await page.reload();
      // The facets are not on the page now: the chip asks for its label itself
      await expect(selectedFilters(page)).toContainText('Ship type: sloop');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    });
  });
});
