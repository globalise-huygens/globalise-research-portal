import { expect, test as it } from '@playwright/test';
import {
  expectTabsCounted,
  expectUrlParams,
  isSearchOfTab,
  isServerFunction,
  results,
  resultTab,
  resultTabs,
  resultTitles,
  search,
  searchField,
  shownTabCount,
  snippets,
  tabCount,
  tabLabels,
  tooltip,
} from './searchPage.ts';

const describe = it.describe;

const toNumber = (count: string) => Number(count.replaceAll(',', ''));

describe('result tabs', () => {
  describe('counts', () => {
    it('shows a tab per object type, each with the number of results of the query', async ({ page }) => {
      await page.goto('/search?q=batavia');
      await expectTabsCounted(page);

      await expect(resultTabs(page).getByRole('tab')).toHaveText(tabLabels.map((label) => new RegExp(`^${label.replace('&', '\\&')} \\(`)));
      expect(toNumber(await tabCount(page, 'Documents'))).toBeGreaterThan(100_000);
      expect(toNumber(await tabCount(page, 'Persons'))).toBeGreaterThan(100);
      expect(toNumber(await tabCount(page, 'Places'))).toBeGreaterThan(5);
      expect(toNumber(await tabCount(page, 'Ships'))).toBeGreaterThan(50);
      expect(toNumber(await tabCount(page, 'Organisations'))).toBeGreaterThan(5);
    });

    // The design colleague, 7 December: the open tab with its name and its number, the others an
    // icon and a rounded number
    it('shows the open tab with its icon, its name and its number, and the others with an icon and a rounded number', async ({ page }) => {
      await page.goto('/search?q=batavia');
      await expectTabsCounted(page);
      const documents = resultTab(page, 'Documents');
      const persons = resultTab(page, 'Persons');
      const places = resultTab(page, 'Places');
      const width = async (name: string) => (await resultTabs(page).getByRole('tab').getByText(name, { exact: true }).boundingBox())!.width;

      // The open tab: all of it
      await expect(documents.locator('svg')).toBeVisible();
      expect(await width('Documents')).toBeGreaterThan(40);
      expect(await shownTabCount(page, 'Documents')).toMatch(/^\d{3},\d{3}$/);
      // Another tab: its icon and a number of a few signs; its name is for a screen reader
      await expect(persons.locator('svg')).toBeVisible();
      expect(await width('Persons')).toBeLessThanOrEqual(1);
      expect(await shownTabCount(page, 'Persons')).toMatch(/^(\d{1,3}|~ \d{1,3}k)$/);
      // A number below a thousand is not rounded
      expect(await shownTabCount(page, 'Places')).toBe(await tabCount(page, 'Places'));
      expect(toNumber(await tabCount(page, 'Places'))).toBeLessThan(1000);

      // The pointer on a tab shows its name and its number itself, in a tooltip as those of the viewer
      await page.mouse.move(0, 0);
      await persons.hover();
      await expect(tooltip(page)).toHaveText(`Persons: ${await tabCount(page, 'Persons')}`);
      await expect(tooltip(page)).toHaveClass(/tooltip/);

      // Another tab that is opened gets its name and its number, and the documents a rounded one
      await places.click();
      await expect(places).toHaveAttribute('aria-selected', 'true');
      expect(await width('Places')).toBeGreaterThan(20);
      expect(await shownTabCount(page, 'Documents')).toMatch(/^~ \d{3}k$/);
      expect(await width('Documents')).toBeLessThanOrEqual(1);
    });

    it('counts all tabs with one request, so the counts appear together', async ({ page }) => {
      const countRequests: string[] = [];
      page.on('request', (request) => {
        if (isServerFunction(request.url(), 'tabCounts')) {
          countRequests.push(request.url());
        }
      });
      await page.goto('/search?q=zeelandia');

      // As soon as one tab has its count, every tab has
      await expect(resultTab(page, 'Documents').getByTestId('tab-count')).toBeVisible();
      expect(await resultTabs(page).getByTestId('tab-count').count()).toBe(tabLabels.length);
      await expectTabsCounted(page);
      expect(countRequests).toHaveLength(1);
    });

    it('shows the number of all records on each tab without a query', async ({ page }) => {
      await page.goto('/search');
      await expectTabsCounted(page);

      expect(toNumber(await tabCount(page, 'Documents'))).toBeGreaterThan(300_000);
      expect(toNumber(await tabCount(page, 'Persons'))).toBeGreaterThan(700_000);
      expect(toNumber(await tabCount(page, 'Concepts'))).toBeGreaterThan(9_000);
    });

    it('does not count a query with an error, which is not searched either', async ({ page }) => {
      await page.goto('/search?q=person:');

      await expect(page.getByText('This query has an error, so it is not searched.')).toBeVisible();
      await expectTabsCounted(page);
      await expect(resultTabs(page).getByRole('tab')).toHaveCount(tabLabels.length);
      await expect(resultTabs(page).getByTestId('tab-count')).toHaveCount(0);
    });

    it('has no tab for an object type without records', async ({ page }) => {
      await page.goto('/search?q=batavia');
      await expectTabsCounted(page);

      await expect(resultTabs(page).getByRole('tab', { name: /Voyages/ })).toHaveCount(0);
    });
  });

  describe('a tab that can’t search the query', () => {
    it('shows a dash instead of 0, and says why on hover', async ({ page }) => {
      await page.goto('/search?q=doctype:letter');
      await expectTabsCounted(page);

      expect(await tabCount(page, 'Ships')).toBe('–');
      expect(await tabCount(page, 'Persons')).toBe('–');
      expect(toNumber(await tabCount(page, 'Documents'))).toBeGreaterThan(0);
      expect(toNumber(await tabCount(page, 'Concepts'))).toBeGreaterThan(0);

      const reason = '“doctype:” is about documents and concepts, so this query is not searched in the ships.';
      await page.mouse.move(0, 0);
      await resultTab(page, 'Ships').hover();
      await expect(tooltip(page)).toHaveText(reason);
      await expect(resultTab(page, 'Ships')).toHaveAccessibleDescription(reason);
    });

    it('says why in place of the results when it is opened', async ({ page }) => {
      await page.goto('/search?q=doctype:letter');

      await resultTab(page, 'Ships').click();

      await expect(page.getByTestId('not-searched')).toHaveText(
        '“doctype:” is about documents and concepts, so this query is not searched in the ships.');
      await expect(results(page)).toHaveCount(0);
    });

    // Lodewijk, 8 December: a + for every filter, so a field for the country of a place, which
    // only the places have
    it('shows a dash on the Documents tab too, for a field that is about records alone, and says why', async ({ page }) => {
      await page.goto('/search?q=country:Indonesia');
      await expectTabsCounted(page);
      const reason = '“country:” is about places, so this query is not searched in the documents.';

      expect(await tabCount(page, 'Documents')).toBe('–');
      expect(await tabCount(page, 'Persons')).toBe('–');
      expect(toNumber(await tabCount(page, 'Places'))).toBeGreaterThan(1000);
      await expect(resultTab(page, 'Documents')).toHaveAccessibleDescription(reason);
      // The open tab says it in place of its results, and the line under the bar reads no documents
      await expect(page.getByTestId('not-searched')).toHaveText(reason);
      await expect(results(page)).toHaveCount(0);
      await expect(page.getByTestId('query-reading')).toHaveText('');

      await resultTab(page, 'Places').click();
      await expect(results(page)).toHaveCount(10);
    });

    it('shows a dash for words that have to be near each other in the text', async ({ page }) => {
      await page.goto('/search?q=(peper nagelen)~5');
      await expectTabsCounted(page);

      expect(await tabCount(page, 'Places')).toBe('–');
      await expect(resultTab(page, 'Places')).toHaveAccessibleDescription(/is about the text of documents/);
    });
  });

  describe('the url', () => {
    it('opens the documents for a search from the bar', async ({ page }) => {
      await page.goto('/search');

      await search(page, 'batavia');

      await expect(resultTab(page, 'Documents')).toHaveAttribute('aria-selected', 'true');
      await expectUrlParams(page, { q: 'batavia', tab: null });
      await expect(snippets(page).first()).toBeVisible();
    });

    it('opens the tab of the url, as a tile on the Explore page asks for', async ({ page }) => {
      await page.goto('/search?tab=ships');

      await expect(resultTab(page, 'Ships')).toHaveAttribute('aria-selected', 'true');
      await expect(results(page)).toHaveCount(10);
      await expect(results(page).first().getByTestId('result-type')).toHaveText(/^ship$/i);
    });

    it('opens the documents for a tab that does not exist', async ({ page }) => {
      await page.goto('/search?q=batavia&tab=letters');

      await expect(resultTab(page, 'Documents')).toHaveAttribute('aria-selected', 'true');
    });

    it('writes the tab to the url and keeps the query', async ({ page }) => {
      await page.goto('/search?q=batavia');

      await resultTab(page, 'Ships').click();

      await expectUrlParams(page, { q: 'batavia', tab: 'ships' });
      await expect(searchField(page)).toHaveText('batavia');
      await expect(resultTitles(page).first()).toHaveText('Batavia');

      await resultTab(page, 'Documents').click();

      await expectUrlParams(page, { q: 'batavia', tab: null });
      await expect(snippets(page).first()).toBeVisible();
    });

    it('goes back and forward through the tabs', async ({ page }) => {
      await page.goto('/search?q=batavia');
      await resultTab(page, 'Ships').click();
      await expect(resultTab(page, 'Ships')).toHaveAttribute('aria-selected', 'true');
      await resultTab(page, 'Places').click();
      await expect(resultTab(page, 'Places')).toHaveAttribute('aria-selected', 'true');

      await page.goBack();
      await expect(resultTab(page, 'Ships')).toHaveAttribute('aria-selected', 'true');
      await expectUrlParams(page, { q: 'batavia', tab: 'ships' });

      await page.goBack();
      await expect(resultTab(page, 'Documents')).toHaveAttribute('aria-selected', 'true');

      await page.goForward();
      await expect(resultTab(page, 'Ships')).toHaveAttribute('aria-selected', 'true');
      await expect(resultTitles(page).first()).toHaveText('Batavia');
    });

    it('opens with a parameter that has the form of a filter of a tab but is none, and keeps it there', async ({ page }) => {
      // The router lets every `<tab>.<name>` through; a link with one that no tab has must not break the page
      await page.goto('/search?q=batavia&tab=ships&ships.colour=red');

      await expect(results(page)).toHaveCount(10);
      await expect(searchField(page)).toBeVisible();

      await resultTab(page, 'Places').click();
      await expect(resultTitles(page).first()).toBeVisible();
      await expectUrlParams(page, { 'tab': 'places', 'ships.colour': 'red' });
    });

    it('keeps the open tab for a new query on the search page', async ({ page }) => {
      await page.goto('/search?q=batavia&tab=ships');
      await expect(resultTitles(page).first()).toHaveText('Batavia');

      await search(page, 'zeelandia');

      await expectUrlParams(page, { q: 'zeelandia', tab: 'ships' });
      await expect(resultTitles(page).first()).toHaveText(/Zeelandia/);
    });

    it('moves through the tabs with the arrow keys, and opens one with Enter', async ({ page }) => {
      await page.goto('/search?q=batavia');
      await expectTabsCounted(page);

      await resultTab(page, 'Documents').focus();
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowRight');
      await expect(resultTab(page, 'Places')).toBeFocused();
      await expectUrlParams(page, { tab: null });

      await page.keyboard.press('Enter');

      await expectUrlParams(page, { q: 'batavia', tab: 'places' });
    });
  });

  describe('results', () => {
    it('opens the object card of a record', async ({ page }) => {
      await page.goto('/search?q=batavia&tab=places');

      await results(page).first().getByRole('link').first().click();

      await expect(page).toHaveURL(/\/hdl:20\.500\.14722\/place:/);
    });

    it('lists persons, ships, organisations, polities, concepts and conversions, each linked to its card', async ({ page }) => {
      const expected = [
        { tab: 'persons', query: 'swaardecroon', card: 'person:' },
        { tab: 'ships', query: 'zeelandia', card: 'ship:' },
        { tab: 'organisations', query: 'batavia', card: 'group:' },
        { tab: 'polities', query: 'siam', card: 'polity:' },
        { tab: 'concepts', query: 'koopman', card: 'thesaurus:' },
        { tab: 'conversions', query: 'gulden', card: 'conversion:' },
      ];
      for (const { tab, query, card } of expected) {
        await page.goto(`/search?q=${query}&tab=${tab}`);

        await expect(results(page).first().getByRole('link').first(), tab)
          .toHaveAttribute('href', new RegExp(`/hdl:20\\.500\\.14722/${card}`));
      }
    });

    it('says so when a tab has no results', async ({ page }) => {
      await page.goto('/search?q=xyzzyplugh&tab=ships');

      await expect(page.getByTestId('no-results')).toHaveText('No ships found.');
      expect(await tabCount(page, 'Ships')).toBe('0');
    });

    it('shows that the results are loading', async ({ page }) => {
      // The results wait until this request is let through
      const held = Promise.withResolvers<undefined>();
      await page.route((url) => isServerFunction(url.href, 'search'), async (route) => {
        await held.promise;
        await route.continue();
      });
      await page.goto('/search?q=batavia&tab=ships');

      await expect(page.getByTestId('results-loading')).toBeVisible();
      held.resolve(undefined);

      await expect(results(page)).toHaveCount(10);
      await expect(page.getByTestId('results-loading')).toHaveCount(0);
    });

    it('searches the other tabs after the search of one tab failed', async ({ page }) => {
      const message = page.getByRole('alert').filter({ hasText: 'This search could not be run.' });
      // Only the search of the ships fails
      await page.route((url) => isServerFunction(url.href, 'search'), (route) => (
        isSearchOfTab(route.request().url(), route.request().postData(), 'ships') ? route.abort() : route.continue()
      ));
      await page.goto('/search?q=batavia&tab=ships');
      await expect(message).toBeVisible();

      await resultTab(page, 'Places').click();

      await expect(message).toHaveCount(0);
      await expect(resultTitles(page).first()).toBeVisible();
    });

    it('shows only the filters of the open tab', async ({ page }) => {
      const kamerZeeland = '05a67eb9-c02d-58de-9bd7-e39fea577b4c';
      await page.goto(`/search?q=batavia&ead=${kamerZeeland}`);
      await expect(page.getByRole('region', { name: 'Selected filters' })).toBeVisible();
      await expect(page.getByTestId('filters-heading')).toHaveText('Filter documents');

      await resultTab(page, 'Ships').click();

      // The panel of the filters names the tab that its filters are of
      await expect(page.getByTestId('filters-heading')).toHaveText('Filter ships');
      await expect(page.getByRole('region', { name: 'Selected filters' })).toHaveCount(0);
      // The filter is kept for the documents
      await expectUrlParams(page, { ead: kamerZeeland, tab: 'ships' });
    });
  });

  // The worked examples of #122 are in workedExamples.e2e.ts
  describe('a polity', () => {
    it('finds a polity by the name of a ruler, and the places with the names of a polity', async ({ page }) => {
      await page.goto('/search?q=polity:"Arung Palakka"&tab=polities');

      await expect(resultTitles(page)).toHaveText('Bone');

      await page.goto('/search?q=polity:Siam&tab=places');
      await expectTabsCounted(page);

      expect(toNumber(await tabCount(page, 'Places'))).toBeGreaterThan(0);
      // The persons who ruled the polity or were its subjects (task 7); a ship has no polity
      expect(toNumber(await tabCount(page, 'Persons'))).toBeGreaterThan(0);
      expect(await tabCount(page, 'Ships')).toBe('–');
    });
  });

  describe('on a phone', () => {
    it.use({ viewport: { width: 390, height: 760 } });

    // Lodewijk, 7 December: one tab alone on the second row, as wide as the screen, looked odd
    it('shows every tab without scrolling sideways, on two rows that are both full, wherever the open tab is', async ({ page }) => {
      await page.goto('/search?q=batavia');
      await expectTabsCounted(page);
      const rows = () => resultTabs(page).getByRole('tab').evaluateAll((tabs) => {
        const perRow = new Map<number, { tabs: number; right: number }>();
        tabs.forEach((tab) => {
          const { top, right } = tab.getBoundingClientRect();
          const row = perRow.get(Math.round(top)) ?? { tabs: 0, right: 0 };
          perRow.set(Math.round(top), { tabs: row.tabs + 1, right: Math.max(row.right, Math.round(right)) });
        });
        return [...perRow.values()];
      });

      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
      const group = (await resultTabs(page).getByRole('tablist').boundingBox())!;
      for (const open of ['Documents', 'Ships', 'Polities & rulers', 'Concepts']) {
        await resultTab(page, open).click();
        await expect(resultTab(page, open)).toHaveAttribute('aria-selected', 'true');
        const found = await rows();
        // Two rows, no tab alone on one, and both as wide as the group
        expect(found.map(({ tabs }) => tabs).sort(), open).toEqual(open === 'Documents' || open === 'Ships' ? [4, 4] : [3, 5]);
        found.forEach(({ right }) => expect(Math.abs(right - Math.round(group.x + group.width)), open).toBeLessThanOrEqual(2));
      }
      await resultTab(page, 'Documents').click();
      // The open tab has its name and its number itself, the others have their name for a screen
      // reader (`resultTab` finds a tab by it) and a rounded number; no brackets here
      expect((await resultTab(page, 'Documents').getByText('Documents').boundingBox())!.width).toBeGreaterThan(40);
      expect((await resultTab(page, 'Ships').getByText('Ships').boundingBox())!.width).toBeLessThanOrEqual(1);
      await expect(resultTab(page, 'Ships').locator('svg')).toBeVisible();
      expect(await resultTab(page, 'Documents').getByTestId('tab-count').innerText()).toMatch(/^[\d,]+$/);

      await resultTab(page, 'Ships').click();

      await expectUrlParams(page, { tab: 'ships' });
      await expect(resultTitles(page).first()).toHaveText('Batavia');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    });
  });
});
