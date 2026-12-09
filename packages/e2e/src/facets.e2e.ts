import { expect, test as it, type Locator, type Page } from '@playwright/test';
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
  tooltip,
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
  documents: ['Date', 'Archive', 'Document type', 'Settlement', 'Language', 'Map'],
  persons: ['Date', 'Place', 'Occupation', 'Status', 'Identity', 'Relation', 'Polity', 'Map'],
  places: ['Place type', 'Place', 'Country', 'Map'],
  ships: ['Date', 'Place', 'Ship type', 'Owner', 'Voyage departure place', 'Voyage arrival place', 'Map'],
  organisations: ['Date', 'Place', 'Organisation type', 'Map'],
  polities: ['Date', 'Place', 'Polity type', 'Dynasty type', 'Dynasty', 'Ruler', 'Map'],
  concepts: ['Concept scheme', 'Broader concept', 'Collection'],
  conversions: ['Date', 'Place', 'Unit', 'Commodity', 'Map'],
};

// The facets that list values; the date and the globe don't
const hasValues = (label: string) => label !== 'Date' && label !== 'Map';

// An id of the index, which a facet must not show: an address, or the placeholder label of a person
const looksLikeId = /https?:|Identified by|^[0-9a-f]{8}-[0-9a-f]{4}/;

describe('facets', () => {
  describe('per tab', () => {
    for (const [tab, labels] of Object.entries(facetsOfTabs)) {
      it(`shows the facets of the ${tab}, each with values`, async ({ page }) => {
        await open(page, `/search?tab=${tab}`);

        await expect(facetHeadings(page)).toHaveText(labels);
        for (const label of labels.filter(hasValues)) {
          await expect(facetValues(page, label).first(), label).toBeVisible();
          await expect(facetValues(page, label).first().getByLabel('Amount of results'), label).toHaveText(/\d/);
        }
      });
    }

    it('shows the values of every facet by their labels, not by the ids that the index holds', async ({ page }) => {
      const idFacets = { ships: ['Place', 'Ship type', 'Owner', 'Voyage departure place', 'Voyage arrival place'], polities: ['Place', 'Ruler'], persons: ['Place', 'Occupation'] };
      for (const [tab, labels] of Object.entries(idFacets)) {
        await open(page, `/search?tab=${tab}`);
        for (const label of labels) {
          const shown = await facetValueLabels(page, label);
          expect(shown.length, `${tab}: ${label}`).toBeGreaterThan(0);
          expect(shown.filter((value) => looksLikeId.test(value)), `${tab}: ${label}`).toEqual([]);
        }
      }
    });

    it('filters the documents by the settlement they were sent from and by their language, and adds each to the search', async ({ page }) => {
      await open(page, '/search?q=slav*');

      // A settlement by its name, a language by its English name and not by its code
      expect(await facetValueLabels(page, 'Settlement')).toContain('Ternate');
      const languages = await facetValueLabels(page, 'Language');
      expect(languages[0]).toBe('Dutch');
      expect(languages).toContain('French');
      expect(languages).not.toContain('fra');

      const french = facetValue(page, 'Language', 'French');
      const count = await facetCount(french);
      await tick(french);
      await expectUrlParams(page, { language: 'fra' });
      await expect(resultRange(page)).toContainText(`of ${count.toLocaleString('en-US')} documents`);

      await addToSearch(facetValue(page, 'Settlement', 'Ternate')).click();
      await expectUrlParams(page, { q: 'slav* settlement:Ternate', language: 'fra' });
      await expect(results(page).first()).toContainText('Ternate');

      await addToSearch(facetValue(page, 'Language', 'French')).click();
      await expectUrlParams(page, { q: 'slav* settlement:Ternate language:French', language: null });
    });

    it('names the owners of ships and the rulers of polities: an organisation by its label, a person by a name', async ({ page }) => {
      await open(page, '/search?tab=ships');
      await expect(facetValue(page, 'Owner', 'The Dutch East India Company')).toBeVisible();

      await open(page, '/search?tab=polities&q=Bone');
      await facetSearch(page).fill('palakka');
      await expect(facet(page, 'Ruler').getByRole('row', { name: 'Arung Palakka', exact: true })).toBeVisible();
    });

    // The design colleague, 7 December: no "Show more", a list that scrolls in a frame of its own
    it('lists the values in a frame of its own, which scrolls to the last of them, without "Show more"', async ({ page }) => {
      await open(page, '/search?tab=ships');
      const list = facet(page, 'Place').getByRole('treegrid');
      await expect(facetValues(page, 'Place').first()).toBeVisible();
      const total = Number(await facetValues(page, 'Place').first().getAttribute('aria-setsize'));

      // More values than the frame shows: about eight of them fit
      expect(total).toBeGreaterThan(40);
      const frame = (await list.boundingBox())!;
      expect(frame.height).toBeLessThanOrEqual(280);
      expect(await list.evaluate((element) => element.scrollHeight)).toBeGreaterThan(1000);
      await expect(facet(page, 'Place').getByRole('button', { name: /^Show (more|fewer)/ })).toHaveCount(0);
      // The list draws the rows that are in its frame, not all of them
      expect(await facetValues(page, 'Place').count()).toBeLessThan(40);

      // Scrolling in the frame goes down to the last value; the page itself stays where it is
      await list.scrollIntoViewIfNeeded();
      const pageAt = await page.evaluate(() => document.querySelector('.site-content')!.scrollTop);
      await expect(async () => {
        await list.evaluate((element) => element.scrollTo(0, element.scrollHeight));
        await expect(facetValues(page, 'Place').last()).toHaveAttribute('aria-posinset', String(total), { timeout: 1000 });
      }).toPass();
      await expect(facetValues(page, 'Place').last()).toBeInViewport();
      expect(await page.evaluate(() => document.querySelector('.site-content')!.scrollTop)).toBe(pageAt);
      expect(Math.round((await list.boundingBox())!.height)).toBe(Math.round(frame.height));
    });

    it('says so under a list that does not hold every value of its filter, and where to find the others', async ({ page }) => {
      await open(page, '/search?tab=persons');

      await expect(facet(page, 'Place').getByTestId('facet-more'))
        .toHaveText(/^The 1,000 of [\d,]+ with the most results\. Search the filters to find others\.$/);
      // A filter whose list holds all of its values has no such line
      await expect(facet(page, 'Polity').getByRole('row').first()).toBeVisible();
      await expect(facet(page, 'Polity').getByTestId('facet-more')).toHaveCount(0);
    });

    it('shows the concept schemes of the thesaurus by their names, and filters the concepts by one', async ({ page }) => {
      await open(page, '/search?tab=concepts');
      const occupations = facetValue(page, 'Concept scheme', 'Occupations');
      const inScheme = await facetCount(occupations);

      await tick(occupations);

      await expect(selectedFilters(page)).toContainText('Concept scheme: Occupations');
      expect(await resultTotal(page)).toBe(inScheme);
      await expectUrlParams(page, { 'concepts.scheme': 'thesaurus:225cef07-5b8e-4a8b-a141-2471a0cffce8' });
    });

    it('says so when a facet has no values for the results', async ({ page }) => {
      await open(page, '/search?tab=polities&q=xyzzyplugh');

      await expect(facet(page, 'Polity type').getByTestId('no-facet-values')).toHaveText('No values for these results.');
    });

    it('shows a facet that could not be loaded as a message, and loads it again', async ({ page }) => {
      let isFailing = true;
      await page.route((url) => isServerFunction(url.href, 'termsFacetItems'), (route) => (isFailing ? route.abort() : route.continue()));
      await open(page, '/search?tab=ships');
      const message = facet(page, 'Owner').getByRole('alert');
      await expect(message).toContainText('This filter could not be loaded.');
      // The rest of the page is there
      await expect(results(page)).toHaveCount(10);

      isFailing = false;
      await message.getByRole('button', { name: 'Try again' }).click();

      await expect(facetValues(page, 'Owner').first()).toBeVisible();
    });
  });

  describe('trees of concepts', () => {
    // The concepts above a value are in the index: a value is the way to it (DECISIONS.md 261)
    it('shows the occupations of the persons under the concepts above them, each level with its number of persons', async ({ page }) => {
      await open(page, '/search?tab=persons');
      const rows = facetValues(page, 'Occupation');
      const top = facet(page, 'Occupation').getByRole('row', { name: 'occupations by activity group', exact: true });
      await expect(top).toHaveAttribute('aria-level', '1');
      await expect(top).toHaveAttribute('aria-expanded', 'false');
      const below = await facetCount(top);

      await top.locator('button[slot="chevron"]').click();

      // The level below it has no more persons than the level
      await expect(rows.nth(1)).toHaveAttribute('aria-level', '2');
      expect(await facetCount(rows.nth(1))).toBeLessThanOrEqual(below);
    });

    it('filters by a level with everything below it, and adds it to the search as that concept', async ({ page }) => {
      await open(page, '/search?tab=persons');
      const rank = facet(page, 'Occupation').getByRole('row', { name: 'rank', exact: true });
      const ranked = await facetCount(rank);

      await tick(rank);
      await expect(selectedFilters(page)).toContainText('Occupation: rank');
      expect(await resultTotal(page)).toBe(ranked);

      await addToSearch(rank).click();
      await expect(pills(page)).toHaveText([/rank/]);
      await expect(selectedFilters(page)).toHaveCount(0);
      expect(await resultTotal(page)).toBe(ranked);
    });

    it('finds a concept in a tree by its Dutch label, and opens the tree down to it', async ({ page }) => {
      await open(page, '/search?tab=persons');

      await facetSearch(page).fill('soldaat');

      const soldier = facet(page, 'Occupation').getByRole('row', { name: 'soldier', exact: true }).first();
      await expect(soldier).toBeVisible();
      await expect(soldier.getByTestId('also-named')).toContainText('soldaat');
      expect(Number(await soldier.getAttribute('aria-level'))).toBeGreaterThan(1);
    });

    it('starts the statuses at the top concepts of the index, which are concepts: each has a "+"', async ({ page }) => {
      await open(page, '/search?tab=persons');
      const activeAs = facet(page, 'Status').getByRole('row', { name: 'active as', exact: true });

      await expect(activeAs).toHaveAttribute('aria-level', '1');
      await expect(addToSearch(activeAs)).toHaveCount(1);
      // More than ten top concepts: the first level of a tree is a list, which scrolls in its frame
      expect(Number(await activeAs.getAttribute('aria-setsize'))).toBeGreaterThan(10);
    });

    it('shows the thesaurus as a tree on the Concepts tab: the concepts with concepts below them', async ({ page }) => {
      await open(page, '/search?tab=concepts');
      const rank = facet(page, 'Broader concept').getByRole('row', { name: 'rank', exact: true });
      await expect(rank).toHaveAttribute('aria-level', '1');
      const ranks = await facetCount(rank);

      await rank.locator('button[slot="chevron"]').click();
      const below = facetValues(page, 'Broader concept').nth((await facetValueLabels(page, 'Broader concept')).indexOf('rank') + 1);
      await expect(below).toHaveAttribute('aria-level', '2');
      // The concepts themselves are the results: a level has no row for itself
      await expect(facet(page, 'Broader concept').getByRole('row', { name: 'not further specified', exact: true })).toHaveCount(0);
      const inLevel = await facetCount(below);
      expect(inLevel).toBeLessThan(ranks);

      await tick(below);
      await expect(selectedFilters(page)).toContainText('Broader concept: ');
      expect(await resultTotal(page)).toBe(inLevel);
    });

    it('narrows the tree of the concepts down to a ticked scheme, and the schemes to a ticked level', async ({ page }) => {
      await open(page, '/search?tab=concepts');
      const rank = facet(page, 'Broader concept').getByRole('row', { name: 'rank', exact: true });
      const ranks = await facetCount(rank);

      await tick(facet(page, 'Concept scheme').getByRole('row', { name: 'Occupations', exact: true }));

      await expect(selectedFilters(page)).toContainText('Concept scheme: Occupations');
      // The ranks that are in that scheme: not more than all of them
      await expect.poll(() => facetCount(rank)).toBeLessThanOrEqual(ranks);
      expect(await facetCount(rank)).toBeGreaterThan(0);
    });

    // A broad level has thousands of concepts below it. A tick and a pill are one value each: the
    // way to the level, and the concept in a way
    it('keeps the other facets and the counts of the tabs when a broad level is ticked or added to the search', async ({ page }) => {
      await open(page, '/search?tab=persons');
      const broad = facet(page, 'Occupation').getByRole('row', { name: 'occupations by activity group', exact: true });
      const below = await facetCount(broad);

      await tick(broad);
      expect(await resultTotal(page)).toBe(below);
      expect(await countedTab(page, 'Persons')).toBe(below);
      await expect(facetValues(page, 'Status').first()).toBeVisible();
      await expect(page.getByText('could not be loaded')).toHaveCount(0);

      await addToSearch(broad).click();
      await expect(pills(page)).toHaveText([/occupations by activity group/]);
      expect(await resultTotal(page)).toBe(below);
      await expect(facetValues(page, 'Status').first()).toBeVisible();
      await expect(page.getByText('could not be loaded')).toHaveCount(0);
      // The other tabs are counted with the pill too
      expect(await countedTab(page, 'Concepts')).toBeGreaterThan(1000);
    });

    it('filters the concepts by two large schemes at once', async ({ page }) => {
      await open(page, '/search?tab=concepts');
      const commodities = facet(page, 'Concept scheme').getByRole('row', { name: 'Commodities', exact: true });
      const occupations = facet(page, 'Concept scheme').getByRole('row', { name: 'Occupations', exact: true });
      const [inCommodities, inOccupations] = [await facetCount(commodities), await facetCount(occupations)];

      await tick(commodities);
      await tick(occupations);
      await expect(selectedFilters(page)).toContainText('Concept scheme: Occupations');

      // A few concepts are in both
      const inEither = await resultTotal(page);
      expect(inEither).toBeGreaterThan(Math.max(inCommodities, inOccupations));
      expect(inEither).toBeLessThanOrEqual(inCommodities + inOccupations);
      expect(await countedTab(page, 'Concepts')).toBe(inEither);
      await expect(page.getByText('could not be loaded')).toHaveCount(0);
    });

    it('counts a scheme by every concept that is in it, also those that hang below the top of another scheme', async ({ page }) => {
      await open(page, '/search?tab=concepts');
      const scheme = facet(page, 'Concept scheme').getByRole('row', { name: 'Not otherwise classified in this thesaurus', exact: true });
      const inScheme = await facetCount(scheme);

      await tick(scheme);

      expect(await resultTotal(page)).toBe(inScheme);
    });

    // A level that is a value itself has persons with just that occupation. They are a row of
    // their own, so that a tick of the one level below it is not a tick of the level (DECISIONS.md 123)
    it('gives a level that is an occupation itself a row of its own, and filters by exactly what is ticked', async ({ page }) => {
      await open(page, '/search?tab=persons');
      await facetSearch(page).fill('steward');
      const steward = facet(page, 'Occupation').getByRole('row', { name: 'steward', exact: true }).first();
      const all = await facetCount(steward);
      await steward.locator('button[slot="chevron"]').click();
      // The first of the rows below it: "not further specified", and not the name again (DECISIONS.md 273)
      const itself = facet(page, 'Occupation').getByRole('row', { name: 'not further specified', exact: true }).first();
      await expect(itself).toHaveAttribute('aria-level', String(Number(await steward.getAttribute('aria-level')) + 1));
      const mate = facet(page, 'Occupation').getByRole('row', { name: "steward's mate", exact: true }).first();
      const [plain, mates] = [await facetCount(itself), await facetCount(mate)];
      expect(plain).toBeLessThan(all);
      // The row of the level itself is no concept with everything below it: no "+"
      await expect(addToSearch(itself)).toHaveCount(0);
      await expect(addToSearch(mate)).toHaveCount(1);

      await tick(mate);
      await expect(selectedFilters(page)).toContainText("Occupation: steward's mate");
      expect(await resultTotal(page)).toBe(mates);

      // With every row below the level ticked, the level is
      await tick(itself);
      await expect(steward.getByRole('checkbox')).toBeChecked();
      expect(await resultTotal(page)).toBe(all);

      await mate.locator('label').click();
      // The chip is not under its level, so it has the name
      await expect(selectedFilters(page)).toContainText('Occupation: steward, not further specified');
      expect(await resultTotal(page)).toBe(plain);
    });

    // The ticks are kept by the concept, as the menu of entity tags in the viewer keeps its own
    it('ticks a concept with two broader concepts in both places, and shows it in the levels above each', async ({ page }) => {
      await open(page, '/search?tab=persons');
      await facetSearch(page).fill("steward's mate");
      const places = facet(page, 'Occupation').getByRole('row', { name: "steward's mate", exact: true });
      await expect(places).toHaveCount(2);
      const mates = await facetCount(places.first());

      await tick(places.first());

      await expect(places.nth(1).getByRole('checkbox')).toBeChecked();
      for (const above of ['steward', 'mate']) {
        const level = facet(page, 'Occupation').getByRole('row', { name: above, exact: true });
        await expect(level.locator('label'), above).toHaveAttribute('data-indeterminate', 'true');
      }
      // One filter, whichever place was ticked
      await expect(selectedFilters(page).getByTestId('selected-filter')).toHaveCount(1);
      expect(await resultTotal(page)).toBe(mates);

      // Unticked in the other place, it is unticked
      await places.nth(1).locator('label').click();
      await expect(places.first().getByRole('checkbox')).not.toBeChecked();
      await expect(selectedFilters(page)).toHaveCount(0);
    });

    it('shows the types of ships, places and organisations as trees too', async ({ page }) => {
      for (const [tab, label] of [['ships', 'Ship type'], ['places', 'Place type'], ['organisations', 'Organisation type'], ['conversions', 'Commodity']]) {
        await open(page, `/search?tab=${tab}`);
        await expect(facetValues(page, label).first(), label).toHaveAttribute('aria-expanded', /true|false/);
      }
    });

    // The places of the records are in their hierarchy too (DECISIONS.md 263)
    it('shows the places of the ships under the places that they are part of, and filters by a level with what is below it', async ({ page }) => {
      await open(page, '/search?tab=ships');
      const java = facet(page, 'Place').getByRole('row', { name: 'Central Java', exact: true });
      await expect(java).toHaveAttribute('aria-level', '1');
      const inJava = await facetCount(java);

      await java.locator('button[slot="chevron"]').click();
      const semarang = facet(page, 'Place').getByRole('row', { name: 'Semarang', exact: true });
      await expect(semarang).toHaveAttribute('aria-level', '2');
      const inSemarang = await facetCount(semarang);
      expect(inSemarang).toBeLessThanOrEqual(inJava);

      await tick(semarang);
      await expect(selectedFilters(page)).toContainText('Place: Semarang');
      expect(await resultTotal(page)).toBe(inSemarang);
      // The level above it has a dash: a part of it is ticked
      await expect(java.locator('label')).toHaveAttribute('data-indeterminate', 'true');

      await tick(java);
      await expect(selectedFilters(page)).toContainText('Place: Central Java');
      expect(await resultTotal(page)).toBe(inJava);
    });

    it('finds a place below another in the tree of places, and opens the tree down to it', async ({ page }) => {
      await open(page, '/search?tab=ships');

      await facetSearch(page).fill('semarang');

      const semarang = facet(page, 'Place').getByRole('row', { name: 'Semarang', exact: true });
      await expect(semarang).toHaveAttribute('aria-level', '2');
      await expect(facet(page, 'Place').getByRole('row', { name: 'Central Java', exact: true })).toHaveAttribute('aria-expanded', 'true');
    });

    it('shows what the places are part of as a tree, on the Places tab: its Place filter', async ({ page }) => {
      await open(page, '/search?tab=places');
      const maluku = facet(page, 'Place').getByRole('row', { name: 'Maluku', exact: true });
      const inMaluku = await facetCount(maluku);

      await tick(maluku);

      await expect(selectedFilters(page)).toContainText('Place: Maluku');
      await expectUrlParams(page, { 'places.part_of': 'place:NEW_ADMIN_1087' });
      expect(await resultTotal(page)).toBe(inMaluku);
      expect(await countedTab(page, 'Places')).toBe(inMaluku);
    });

    it('opens a small tree by itself, and a level that is the only one of its level', async ({ page }) => {
      // All ships have one top level of types; closed it would say nothing
      await open(page, '/search?tab=ships');
      await expect(facetValues(page, 'Ship type').first()).toHaveAttribute('aria-expanded', 'true');
      await expect(facetValues(page, 'Ship type').nth(1)).toHaveAttribute('aria-level', '2');

      // The many occupations of all persons stay closed; the few document types are open
      await open(page, '/search?tab=persons');
      await expect(facetValues(page, 'Occupation').first()).toHaveAttribute('aria-expanded', 'false');
      await open(page, '/search');
      await expect(facetValues(page, 'Document type').first()).toHaveAttribute('aria-expanded', 'true');
    });
  });

  // What the data says about a value, as the tags of the viewer show it (DECISIONS.md 136)
  describe('the card of a value', () => {
    const card = (page: Page) => page.locator('.entity-preview-card');
    const hasCard = (value: Locator) => value.getByTestId('has-card');
    // Moves the pointer onto a value until its card is there. A list draws its rows again when
    // the page scrolls to it or its values arrive, and a row that appears under a pointer that
    // lies still does not know that the pointer is on it
    async function pointAt(value: Locator) {
      const page = value.page();
      await expect(async () => {
        await page.mouse.move(0, 0);
        await hasCard(value).hover();
        await expect(card(page)).toBeVisible({ timeout: 2000 });
      }).toPass();
    }

    it('shows the card of a concept when the pointer is on its name: its definition, and what is above it', async ({ page }) => {
      await open(page, '/search?tab=persons');
      await facetSearch(page).fill('soldier');
      const soldier = facet(page, 'Occupation').getByRole('row', { name: 'soldier', exact: true }).first();

      // Again when the list was drawn anew while the page settled: the card goes with its row
      await expect(async () => {
        await pointAt(soldier);
        await expect(card(page)).toContainText('Warrior who serves for pay', { timeout: 3000 });
        await expect(card(page)).toContainText('Definition');
        await expect(card(page)).toContainText('Broader');
        // To its full card
        await expect(card(page).getByRole('link', { name: 'soldier', exact: true })).toHaveAttribute('href', /\/hdl:20\.500\.14722\/thesaurus:16c0ecc0-/);
        // Next to the facets, not over them
        const facets = (await facet(page, 'Occupation').boundingBox())!;
        const beside = await card(page).boundingBox({ timeout: 1000 });
        expect(beside!.x).toBeGreaterThanOrEqual(facets.x + facets.width - 40);
      }).toPass();
      // The pointer on a name ticks nothing
      await expect(soldier.getByRole('checkbox')).not.toBeChecked();

      // A click on the name is still a tick
      await tick(soldier);
      await expect(selectedFilters(page)).toContainText('Occupation: soldier');
    });

    it('opens the full card of a value with the title of its small card', async ({ page }) => {
      await open(page, '/search?tab=persons');
      await facetSearch(page).fill('soldier');
      const soldier = facet(page, 'Occupation').getByRole('row', { name: 'soldier', exact: true }).first();
      const title = card(page).getByRole('link', { name: 'soldier', exact: true });

      // The card goes with its row when the list is drawn anew while the page settles
      await expect(async () => {
        await pointAt(soldier);
        // The click is what is tried again; the page that it opens is waited for below
        await title.click({ timeout: 3000, noWaitAfter: true });
      }).toPass();

      await expect(page).toHaveURL(/\/hdl:20\.500\.14722\/thesaurus:16c0ecc0-/);
    });

    it('shows the card of a place, and of a concept scheme', async ({ page }) => {
      await open(page, '/search?tab=ships');
      await pointAt(facetValue(page, 'Place', 'Jakarta'));
      await expect(card(page)).toContainText('Jakarta');
      await expect(card(page)).toContainText('Batavia');

      await open(page, '/search?tab=concepts');
      await pointAt(facet(page, 'Concept scheme').getByRole('row', { name: 'Occupations', exact: true }));
      await expect(card(page).getByRole('link', { name: /Occupations/ }).first()).toBeVisible();
    });

    it('has a card for every value that is a record, and for no other', async ({ page }) => {
      // A name is no record, and neither is a part of the archive; a document type is a concept
      await open(page, '/search?tab=persons');
      await expect(hasCard(facetValues(page, 'Polity').first())).toHaveCount(0);
      await expect(hasCard(facetValues(page, 'Occupation').first())).toHaveCount(1);

      await open(page, '/search');
      await expect(hasCard(facetValues(page, 'Archive').first())).toHaveCount(0);
      await expect(hasCard(facetValues(page, 'Document type').first())).toHaveCount(1);
    });
  });

  describe('what the index has but can\u2019t search', () => {
    it('filters the places by country', async ({ page }) => {
      await open(page, '/search?tab=places');
      const japan = facetValue(page, 'Country', 'Japan');
      const inJapan = await facetCount(japan);

      await tick(japan);

      await expect(selectedFilters(page)).toContainText('Country: Japan');
      expect(await resultTotal(page)).toBe(inJapan);
      expect(await countedTab(page, 'Places')).toBe(inJapan);
      await expectUrlParams(page, { 'places.country': 'Japan' });
    });

    it('filters the organisations by type, and finds them by concept:', async ({ page }) => {
      await open(page, '/search?tab=organisations');
      const top = facetValues(page, 'Organisation type').first();
      const typed = await facetCount(top);

      await addToSearch(top).click();

      await expect.poll(() => new URL(page.url()).searchParams.get('q')).toMatch(/^@\{concept\|/);
      expect(await resultTotal(page)).toBe(typed);
    });
  });

  describe('the globe', () => {
    const globe = (page: Page) => facet(page, 'Map').getByTestId('results-globe');
    const places = async (page: Page) => Number(await globe(page).getAttribute('data-places'));

    // The globe turns to the middle of its places; with the few places of Ambon one is there
    async function clickMiddle(page: Page) {
      const canvas = globe(page).locator('canvas');
      await canvas.scrollIntoViewIfNeeded();
      // Until it has turned
      await page.waitForTimeout(2500);
      const { x, y, width, height } = (await canvas.boundingBox())!;
      await page.mouse.click(x + width / 2, y + height / 2);
    }

    it('shows the settlements of the documents on a globe, and filters the documents by the one that is clicked', async ({ page }) => {
      // The documents that were sent from Ternate alone or with another settlement: its dot is in the middle
      await open(page, '/search?q=slav*&settlement=Ternate');
      await expect(globe(page).locator('canvas')).toBeVisible();
      const ofTernate = await places(page);
      expect(ofTernate).toBeGreaterThan(0);
      expect(ofTernate).toBeLessThan(35);

      // Without the filter: every settlement with a place
      await open(page, '/search?q=slav*');
      await expect.poll(() => places(page)).toBeGreaterThan(25);
    });

    it('shows the places of the results on a globe, without a text under it', async ({ page }) => {
      await open(page, '/search?tab=places&q=ambon');

      await expect(globe(page).locator('canvas')).toBeVisible();
      expect(await places(page)).toBeGreaterThan(5);
      await expect(globe(page)).toHaveText('');
    });

    // The design colleague, 7 December: a real small card, from which the full card can be opened
    it('shows the card of the place under the pointer, which stays while the pointer goes onto it and leads to the full card', async ({ page }) => {
      await open(page, '/search?tab=places&q=ambon');
      const canvas = globe(page).locator('canvas');
      await canvas.scrollIntoViewIfNeeded();
      // Until it has turned to the places of Ambon, which are then in its middle
      await page.waitForTimeout(2500);
      const { x, y, width, height } = (await canvas.boundingBox())!;
      const placeCard = page.getByTestId('place-card');

      // The pointer goes over the middle of the globe until it is on a dot
      const steps = [-12, -8, -4, 0, 4, 8, 12];
      for (const down of steps) {
        for (const right of steps) {
          if (await placeCard.count() === 0) {
            await page.mouse.move(x + width / 2 + right, y + height / 2 + down);
            // The card comes a moment after the pointer is on a dot
            await page.waitForTimeout(80);
          }
        }
      }

      // Its name, whichever place it is; what its record adds differs per place
      await expect(placeCard).toContainText(/\S/);
      // The card of the viewer (`EntityPreviewCard`), once its record is read with the link to the full card
      const link = placeCard.locator('.entity-preview-card').getByRole('link').first();
      await expect(link).toHaveAttribute('href', /^\/hdl:20\.500\.14722\/place:/);

      // Onto the card: it stays, so that the link can be clicked
      const { x: left, y: top } = (await link.boundingBox())!;
      await page.mouse.move(left + 4, top + 4, { steps: 6 });
      await page.waitForTimeout(600);
      await expect(placeCard).toBeVisible();
      await page.mouse.click(left + 4, top + 4);
      await expect(page).toHaveURL(/\/hdl:20\.500\.14722\/place:/);
    });

    it('leaves a place on the far side of the globe alone: the pointer above it shows no card', async ({ page }) => {
      await open(page, '/search?tab=places&q=ambon');
      const canvas = globe(page).locator('canvas');
      await canvas.scrollIntoViewIfNeeded();
      // Until it has turned to the places of Ambon, which are then in its middle
      await page.waitForTimeout(2500);
      const { x, y, width, height } = (await canvas.boundingBox())!;
      const [middleX, middleY] = [x + width / 2, y + height / 2];

      // Half a turn, in three drags of a sixth: the places of Ambon are right behind the middle now
      const sixthOfATurn = (width / 2 - 1) * Math.sin(Math.PI / 3);
      for (let drag = 0; drag < 3; drag++) {
        await page.mouse.move(middleX, middleY);
        await page.mouse.down();
        await page.mouse.move(middleX + sixthOfATurn, middleY, { steps: 12 });
        await page.mouse.up();
      }

      // The pointer goes over the middle of the globe, as it does to find a dot
      const steps = [-12, -8, -4, 0, 4, 8, 12];
      for (const down of steps) {
        for (const right of steps) {
          await page.mouse.move(middleX + right, middleY + down);
          await page.waitForTimeout(80);
          expect(await page.getByTestId('place-card').count()).toBe(0);
        }
      }
    });

    it('filters the places on the place of a dot, and shows that as a chip', async ({ page }) => {
      await open(page, '/search?tab=places&q=ambon');
      const all = await resultTotal(page);

      await clickMiddle(page);

      await expect(selectedFilters(page)).toContainText(/Place: \S/);
      await expect.poll(() => resultTotal(page)).toBe(1);
      expect(new URL(page.url()).searchParams.get('places.place')).toContain('place:');

      await selectedFilters(page).getByRole('button', { name: /^Remove the filter / }).click();
      await expect.poll(() => resultTotal(page)).toBe(all);
    });

    it('has the places of the persons on a globe too, and filters the persons on one of them', async ({ page }) => {
      await open(page, '/search?tab=persons');
      const all = await resultTotal(page);
      // Also the birthplaces that only GeoNames has
      expect(await places(page)).toBeGreaterThan(5000);

      await clickMiddle(page);

      await expect(selectedFilters(page)).toContainText(/Place: \S/);
      await expect.poll(() => resultTotal(page)).toBeLessThan(all);
      expect(new URL(page.url()).searchParams.get('persons.place')).not.toBeNull();
      // The place facet shows the same selection: the place is the first of its list, ticked.
      // The list draws the rows that are near the window, so it is brought there first
      await facet(page, 'Place').getByRole('button', { name: 'Place', exact: true }).scrollIntoViewIfNeeded();
      await expect(facetValues(page, 'Place').first().getByRole('checkbox')).toBeChecked();
    });

    it('says so when the results have no places, and is not on the tab without places', async ({ page }) => {
      await open(page, '/search?tab=places&q=xyzzyplugh');
      await expect(facet(page, 'Map').getByTestId('globe-empty')).toBeVisible();

      // The documents have the settlements they were sent from; the concepts have no places
      await resultTab(page, 'Concepts').click();
      await expect(facet(page, 'Map')).toHaveCount(0);
    });
  });

  describe('counts and selections', () => {
    it('counts a value for the query and the other facets; values of one facet add up, facets narrow down', async ({ page }) => {
      await open(page, '/search?tab=ships');
      const banten = facetValue(page, 'Place', 'Banten');
      const sumbawa = facetValue(page, 'Place', 'Sumbawa');
      const inBanten = await facetCount(banten);
      const inSumbawa = await facetCount(sumbawa);
      const ownedBefore = await facetCount(facetValues(page, 'Owner').first());

      // One value: as many results as the facet said
      await tick(banten);
      expect(await resultTotal(page)).toBe(inBanten);
      // The other values of the facet keep their count: they are alternatives
      expect(await facetCount(sumbawa)).toBe(inSumbawa);

      // A second value of the same facet: either of them
      await tick(sumbawa);
      await expect.poll(() => resultTotal(page)).toBeGreaterThan(Math.max(inBanten, inSumbawa));
      const either = await resultTotal(page);
      expect(either).toBeLessThanOrEqual(inBanten + inSumbawa);

      // A value of another facet is counted with the selection of this one, and narrows it down.
      // Once ticked it stays the first of its list. Its list follows the two places first
      const owner = facetValues(page, 'Owner').first();
      await expect.poll(() => facetCount(owner)).not.toBe(ownedBefore);
      await tick(owner);
      // The list of the owners can still be on its way to the second place when its first value
      // is ticked: the number that counts is the one that the ticked owner has once it is there
      await expect.poll(async () => await resultTotal(page) - await facetCount(owner)).toBe(0);
      const owned = await resultTotal(page);
      expect(owned).toBeLessThan(either);
      expect(await countedTab(page, 'Ships')).toBe(owned);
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

    it('ticks a value with the keyboard: Space on its row, which then says that it is selected', async ({ page }) => {
      await open(page, '/search?tab=ships&q=batavia');
      const jakarta = facetValue(page, 'Place', 'Jakarta');
      await expect(jakarta).toHaveAttribute('aria-selected', 'false');

      await jakarta.focus();
      await page.keyboard.press('Space');

      await expect(jakarta.getByRole('checkbox')).toBeChecked();
      await expect(jakarta).toHaveAttribute('aria-selected', 'true');
      await expect(selectedFilters(page)).toContainText('Place: Jakarta');

      // Escape leaves the ticks; Space unticks
      await jakarta.focus();
      await page.keyboard.press('Escape');
      await expect(jakarta.getByRole('checkbox')).toBeChecked();
      await page.keyboard.press('Space');
      await expect(jakarta.getByRole('checkbox')).not.toBeChecked();
      await expect(selectedFilters(page)).toHaveCount(0);
    });

    it('opens a level of a tree with the arrow keys, and ticks a value below it with Space', async ({ page }) => {
      await open(page, '/search?q=batavia');
      const zeeland = facetValue(page, 'Archive', 'Deel II Kamer Zeeland');

      await zeeland.focus();
      await page.keyboard.press('ArrowRight');
      await expect(zeeland).toHaveAttribute('aria-expanded', 'true');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Space');

      // The level has a dash: some of what is below it is ticked
      await expect(selectedFilters(page)).toContainText('Archive:');
      await expect(zeeland.getByRole('checkbox')).toHaveJSProperty('indeterminate', true);
      await expect(zeeland).toHaveAttribute('aria-selected', 'false');
    });

    it('remembers the selection of each tab, and shows the chips of the open tab only', async ({ page }) => {
      await open(page, '/search?tab=ships');
      await tick(facetValue(page, 'Place', 'Makassar'));
      await expect(selectedFilters(page)).toContainText('Place: Makassar');

      await resultTab(page, 'Persons').click();
      await expect(selectedFilters(page)).toHaveCount(0);
      await tick(facetValue(page, 'Polity', 'Laos'));
      await expect(selectedFilters(page)).toContainText('Polity: Laos');
      await expect(selectedFilters(page)).not.toContainText('Makassar');

      await resultTab(page, 'Ships').click();
      await expect(selectedFilters(page)).toContainText('Place: Makassar');
      await expect(selectedFilters(page)).not.toContainText('Laos');
      await expect(facetValue(page, 'Place', 'Makassar').getByRole('checkbox')).toBeChecked();
      // Both are in the url, each under its own tab
      const params = new URL(page.url()).searchParams;
      expect(params.get('ships.place')).toContain('place:');
      expect(params.get('persons.polity')).toBe('Laos');
    });

    it('removes a value with its chip', async ({ page }) => {
      await open(page, '/search?tab=ships');
      const all = await resultTotal(page);
      await tick(facetValue(page, 'Place', 'Makassar'));
      await expect(selectedFilters(page)).toContainText('Place: Makassar');

      await selectedFilters(page).getByRole('button', { name: /^Remove the filter / }).click();

      await expect(selectedFilters(page)).toHaveCount(0);
      await expect(facetValue(page, 'Place', 'Makassar').getByRole('checkbox')).not.toBeChecked();
      expect(await resultTotal(page)).toBe(all);
    });

    it('labels the chip of a value from a link, also when its facet has no results for the value', async ({ page }) => {
      await open(page, '/search?tab=ships');
      const texel = facetValue(page, 'Place', 'Texel');
      await tick(texel);
      await expect(selectedFilters(page)).toContainText('Place: Texel');
      const link = page.url();

      await open(page, `${link}&q=xyzzyplugh`);

      // No ship has that name, so the value has no results: it is still listed, ticked, and labelled
      await expect(selectedFilters(page)).toContainText('Place: Texel');
      await expect(texel.getByRole('checkbox')).toBeChecked();
      expect(await facetCount(texel)).toBe(0);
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

      await expect(bars).toHaveCount(9);
      await expect(facet(page, 'Date').getByRole('textbox', { name: 'From' })).toHaveValue('1600');
      await expect(facet(page, 'Date').getByRole('textbox', { name: 'To' })).toHaveValue('1824');
      await bars.nth(4).focus();
      await expect(page.getByRole('tooltip')).toContainText('1700–1724');
      await expect(page.getByRole('tooltip')).toContainText(/[\d,]+ results?/);
    });

    // The design colleague, 7 December: a click on a bar selects its period, and the bars are grey
    it('selects the years of a bar with a click on it, and with Enter', async ({ page }) => {
      await open(page, '/search?tab=ships');
      const bars = facet(page, 'Date').locator('svg g[role="button"]');
      await expect(bars).toHaveCount(9);
      await expect(bars.nth(4).locator('rect').last()).toHaveCSS('fill', 'rgb(179, 179, 179)');

      await bars.nth(4).click();

      await expectUrlParams(page, { date: '1700:1724' });
      await expect(selectedFilters(page)).toContainText('Date: 1700–1724');
      await expect(facet(page, 'Date').getByRole('textbox', { name: 'From' })).toHaveValue('1700');
      await expect(facet(page, 'Date').getByRole('textbox', { name: 'To' })).toHaveValue('1724');

      await bars.nth(5).focus();
      await expect(tooltip(page)).toContainText('Click to select these years');
      await page.keyboard.press('Enter');

      await expectUrlParams(page, { date: '1725:1749' });
      await expect(selectedFilters(page)).toContainText('Date: 1725–1749');
    });

    it('is no filter for all years, and goes back to all years when its chip is removed', async ({ page }) => {
      await open(page, '/search?tab=ships&date=1700:1710');
      const from = facet(page, 'Date').getByRole('textbox', { name: 'From' });
      const to = facet(page, 'Date').getByRole('textbox', { name: 'To' });
      await expect(from).toHaveValue('1700');

      await selectedFilters(page).getByRole('button', { name: /^Remove the filter / }).click();
      await expect(from).toHaveValue('1600');
      await expect(to).toHaveValue('1824');
      await expectUrlParams(page, { date: null });

      await to.fill('1650');
      await to.press('Enter');
      await expectUrlParams(page, { date: '1600:1650' });
      await to.fill('1824');
      await to.press('Enter');
      await expectUrlParams(page, { date: null });
    });

    it('adds the years of a link that are outside the slider as they are, and takes the filter away', async ({ page }) => {
      // The slider went to 1899 before, so there are such links
      await open(page, '/search?date=1750:1850');
      await expect(selectedFilters(page)).toContainText('Date: 1750–1850');
      await expect(facet(page, 'Date').getByRole('textbox', { name: 'To' })).toHaveValue('1824');
      const add = facet(page, 'Date').getByTestId('add-to-search');
      await expect(add).toContainText('Add 1750–1850 to the search');
      // With room between the years and the button
      const years = (await facet(page, 'Date').getByRole('textbox', { name: 'To' }).boundingBox())!;
      expect((await add.boundingBox())!.y - (years.y + years.height)).toBeGreaterThanOrEqual(8);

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
    // The design colleague, 7 December: a filter and "add to search" have to be told apart
    it('says what the + does, turns it white and lights the search bar up while the pointer is on it', async ({ page }) => {
      await open(page, '/search?tab=ships');
      const add = addToSearch(facetValue(page, 'Place', 'Makassar'));
      const bar = page.getByTestId('search-field');

      // The panel says whose filters these are, and what the box and the + of a value do
      await expect(page.getByTestId('filters-heading')).toHaveText('Filter ships');
      await expect(page.getByTestId('filters-legend'))
        .toHaveText(/Tick a value to filter these ships\.\s*adds it to the search bar, for every tab\./);
      // The plus of the legend is the icon that the values have
      await expect(page.getByTestId('filters-legend').locator('svg')).toBeVisible();

      await page.mouse.move(0, 0);
      await expect(bar).not.toHaveAttribute('data-receives');
      await add.hover();

      // What a click adds: the term itself, as a pill in the colour of its type, and what it does
      await expect(tooltip(page)).toHaveText(/^Adds\s*Makassar\s*to the search bar, as place:\.\s*It then searches every tab\. A tick filters this tab only\.$/);
      await expect(tooltip(page).getByTestId('added-term')).toHaveText('Makassar');
      // Without an icon: the sentence says which field it is (Lodewijk, 8 December)
      await expect(tooltip(page).getByTestId('added-term').locator('svg')).toHaveCount(0);
      await expect(tooltip(page)).toHaveClass(/tooltip/);
      await expect(bar).toHaveAttribute('data-receives');
      await expect(bar).toHaveCSS('outline-style', 'solid');
      await expect(add.locator('svg')).toHaveCSS('background-color', 'rgb(255, 255, 255)');

      await page.mouse.move(0, 0);
      await expect(bar).not.toHaveAttribute('data-receives');

      // With the keyboard too: → from the row goes to its box, and → again to its +. And a value
      // that is added leaves the bar as it was
      await facetValue(page, 'Place', 'Makassar').focus();
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowRight');
      await expect(add).toBeFocused();
      await expect(bar).toHaveAttribute('data-receives');
      await page.keyboard.press('Enter');
      await expect(pills(page)).toHaveText([/Makassar/]);
      await expect(bar).not.toHaveAttribute('data-receives');
    });

    it('says which years the + of the date adds, as they are written in a query', async ({ page }) => {
      await open(page, '/search?tab=ships&date=1700:1710');

      await page.mouse.move(0, 0);
      await addToSearch(facet(page, 'Date')).hover();

      await expect(tooltip(page).getByTestId('added-term')).toHaveText('year:1700-1710');
      await expect(tooltip(page)).toContainText('to the search bar.');
    });

    it('writes a value in the search bar as a pill, takes it out of the facet, and finds the same', async ({ page }) => {
      await open(page, '/search?tab=ships');
      const makassar = facetValue(page, 'Place', 'Makassar');
      const inMakassar = await facetCount(makassar);
      await tick(makassar);
      await expect(selectedFilters(page)).toContainText('Place: Makassar');

      await addToSearch(makassar).click();

      await expect(pills(page)).toHaveText([/Makassar/]);
      await expect(selectedFilters(page)).toHaveCount(0);
      await expectUrlParams(page, { 'ships.place': null, 'tab': 'ships' });
      expect(new URL(page.url()).searchParams.get('q')).toMatch(/^@\{place\|.*place.*\|Makassar\}$/);
      expect(await resultTotal(page)).toBe(inMakassar);
      expect(await countedTab(page, 'Ships')).toBe(inMakassar);
      // The value itself is still in the list, and not ticked
      await expect(facetValue(page, 'Place', 'Makassar').getByRole('checkbox')).not.toBeChecked();
    });

    it('finds as many as the number behind the value, also when another value of the facet is ticked', async ({ page }) => {
      await open(page, '/search?tab=ships');
      await tick(facetValue(page, 'Place', 'Banten'));
      await expect(selectedFilters(page)).toContainText('Place: Banten');
      // Values of one facet are alternatives: the others keep their number
      const sumbawa = facetValue(page, 'Place', 'Sumbawa');
      const inSumbawa = await facetCount(sumbawa);

      await addToSearch(sumbawa).click();

      // The selection of the facet goes; with Banten still ticked, a ship would have to have both
      await expect(pills(page)).toHaveText([/Sumbawa/]);
      await expect(selectedFilters(page)).toHaveCount(0);
      await expectUrlParams(page, { 'ships.place': null });
      expect(await resultTotal(page)).toBe(inSumbawa);
    });

    // The regions of the place hierarchy have no names in the index: a pill finds them by their id
    it('adds a level of the tree of places, and finds the records of the places within it too', async ({ page }) => {
      await open(page, '/search?tab=ships');
      const java = facet(page, 'Place').getByRole('row', { name: 'Central Java', exact: true });
      const inJava = await facetCount(java);
      await java.locator('button[slot="chevron"]').click();
      const inSemarang = await facetCount(facet(page, 'Place').getByRole('row', { name: 'Semarang', exact: true }));

      await addToSearch(java).click();

      await expect(pills(page)).toHaveText([/Central Java/]);
      // Also the ships with a place of the region as the start or the end of a voyage only
      expect(await resultTotal(page)).toBeGreaterThanOrEqual(inJava);
      expect(inJava).toBeGreaterThan(inSemarang);
      // A filter is for its own tab; the pill is searched on the others too
      expect(await countedTab(page, 'Persons')).toBeGreaterThan(0);
    });

    // Lodewijk, 8 December: "I don't see + icons in all the filters; add those everywhere"
    it('adds a place of the Places tab as the place with the places within it: what its row counts', async ({ page }) => {
      await open(page, '/search?tab=places');
      const maluku = facet(page, 'Place').getByRole('row', { name: 'Maluku', exact: true });
      const inMaluku = await facetCount(maluku);

      await page.mouse.move(0, 0);
      await addToSearch(maluku).hover();
      await expect(tooltip(page)).toContainText(/Adds\s*Maluku\s*to the search bar, as place:/);
      await addToSearch(maluku).click();

      await expect(pills(page)).toHaveText([/Maluku/]);
      expect(await resultTotal(page)).toBe(inMaluku);
      expect(await countedTab(page, 'Places')).toBe(inMaluku);
      // The place itself is the first of them
      await expect(results(page).first().getByRole('heading')).toHaveText('Maluku');
      // As on the other tabs: the persons of the places within it
      expect(await countedTab(page, 'Persons')).toBeGreaterThan(0);
    });

    it('adds a place that the gazetteer does not have by its address elsewhere, and finds the records that name it', async ({ page }) => {
      // Stockholm is the birthplace of thousands of persons, and no place of the gazetteer
      await open(page, '/search?tab=persons');
      // Found with the search field of the filters, so that its row is the first of its list
      await facetSearch(page).fill('stockholm');
      const stockholm = facetValue(page, 'Place', 'Stockholm');
      const inStockholm = await facetCount(stockholm);

      await addToSearch(stockholm).click();

      await expect(pills(page)).toHaveText([/Stockholm/]);
      // Its id in the pill is its address at GeoNames, written as a pill writes an id
      expect(decodeURIComponent(new URL(page.url()).searchParams.get('q')!)).toMatch(/^@\{place\|https?:\/\/sws\.geonames\.org\/\d+\/?\|Stockholm\}$/);
      expect(await resultTotal(page)).toBe(inStockholm);
      // It has no record, so its card has its name alone
      await pills(page).first().click();
      await expect(page.getByTestId('pill-card')).toContainText('Stockholm');
      await expect(page.getByTestId('pill-card').getByRole('link')).toHaveCount(0);
    });

    it('adds a document type below another as the concept that it is', async ({ page }) => {
      await open(page, '/search');
      // The tree of the document types is small, so it is open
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
      // The occupations are a tree; searching the filters opens it down to the soldier
      await facetSearch(page).fill('soldier');
      const soldier = facet(page, 'Occupation').getByRole('row', { name: 'soldier', exact: true }).first();
      const soldiers = await facetCount(soldier);

      await addToSearch(soldier).click();

      await expect(pills(page)).toHaveText([/soldier/]);
      await expect(searchField(page)).toContainText('jan');
      expect(new URL(page.url()).searchParams.get('q')).toMatch(/^jan @\{profession\|/);
      // A level of the tree and its pill are both the concept with everything below it
      expect(await resultTotal(page)).toBe(soldiers);

      await page.goBack();
      await expectUrlParams(page, { q: 'jan' });
      await expect(pills(page)).toHaveCount(0);
    });

    it('writes each kind of value as its own field: a status, a document type, a place, a name, the years', async ({ page }) => {
      const query = () => new URL(page.url()).searchParams.get('q');

      await open(page, '/search?tab=persons');
      await facetSearch(page).fill('free person');
      await addToSearch(facet(page, 'Status').getByRole('row', { name: 'free person', exact: true }).first()).click();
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

    // Lodewijk, 8 December: "I don't see + icons in all the filters; add those everywhere (except in the globe)"
    it('has a "+" on the values of every filter of every tab', async ({ page }) => {
      for (const [tab, labels] of Object.entries(facetsOfTabs)) {
        await open(page, `/search?tab=${tab}`);
        for (const label of labels.filter(hasValues)) {
          await expect(facetValues(page, label).first(), `${tab}: ${label}`).toBeVisible();
          await expect(addToSearch(facetValues(page, label).first()), `${tab}: ${label}`).toHaveCount(1);
        }
      }
    });

    // The country of a place and the scheme and the collection of a concept had no field in the
    // query language. They have one each now, which only their own tab searches
    for (const { tab, name, label, term } of [
      { tab: 'places', name: 'Places', label: 'Country', term: /^country:/ },
      { tab: 'concepts', name: 'Concepts', label: 'Concept scheme', term: /^@\{scheme\|/ },
      { tab: 'concepts', name: 'Concepts', label: 'Collection', term: /^@\{collection\|/ },
    ]) {
      it(`adds a value of ${label} as a field of its own, and finds as many as the number behind the value`, async ({ page }) => {
        await open(page, `/search?tab=${tab}`);
        const value = facetValues(page, label).first();
        const counted = await facetCount(value);

        await addToSearch(value).click();

        await expect.poll(() => new URL(page.url()).searchParams.get('q')).toMatch(term);
        expect(await resultTotal(page)).toBe(counted);
        expect(await countedTab(page, name)).toBe(counted);
        // No other tab has such records: each says so, the documents too
        expect(await tabCount(page, 'Documents')).toBe('–');
        expect(await tabCount(page, 'Persons')).toBe('–');
      });
    }

    it('finds a scheme of the thesaurus by the words of its label, when it is typed', async ({ page }) => {
      await open(page, '/search?tab=concepts');
      const occupations = facetValue(page, 'Concept scheme', 'Occupations');
      const counted = await facetCount(occupations);

      await open(page, '/search?tab=concepts&q=scheme:occupations');

      expect(await resultTotal(page)).toBe(counted);
    });
  });

  describe('the search field above the facets', () => {
    it('searches the values of all facets of the tab at once', async ({ page }) => {
      await open(page, '/search?tab=ships');
      await expect(facetValues(page, 'Place').nth(5)).toBeVisible();

      await facetSearch(page).fill('texel');

      for (const label of ['Place', 'Voyage departure place', 'Voyage arrival place']) {
        await expect(facetValues(page, label), label).toHaveText([/Texel/]);
      }
      await expect(facet(page, 'Ship type').getByTestId('no-facet-values')).toHaveText('No values with “texel”.');
      await expect(facet(page, 'Owner').getByTestId('no-facet-values')).toBeVisible();
      // The date has no values to search
      await expect(facet(page, 'Date').getByRole('textbox', { name: 'From' })).toBeVisible();

      await page.getByRole('button', { name: 'Clear the search of the filters' }).click();
      await expect(facetValues(page, 'Place').nth(5)).toBeVisible();
      await expect(facetValues(page, 'Owner').nth(5)).toBeVisible();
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
      const bookkeeper = facet(page, 'Occupation').getByRole('row', { name: 'bookkeeper', exact: true }).first();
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
      await expect(facetValues(page, 'Place').nth(5)).toBeVisible();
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
