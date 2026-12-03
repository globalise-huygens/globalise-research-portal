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
  snippets,
  tabCount,
  tabLabels,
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
      await expect(resultTab(page, 'Ships').getByTitle(reason)).toBeVisible();
      await expect(resultTab(page, 'Ships')).toHaveAccessibleDescription(reason);
    });

    it('says why in place of the results when it is opened', async ({ page }) => {
      await page.goto('/search?q=doctype:letter');

      await resultTab(page, 'Ships').click();

      await expect(page.getByTestId('not-searched')).toHaveText(
        '“doctype:” is about documents and concepts, so this query is not searched in the ships.');
      await expect(results(page)).toHaveCount(0);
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

      await resultTab(page, 'Ships').click();

      await expect(page.getByRole('region', { name: 'Selected filters' })).toHaveCount(0);
      // The filter is kept for the documents
      await expectUrlParams(page, { ead: kamerZeeland, tab: 'ships' });
    });
  });

  describe('the worked examples', () => {
    it('opens a person on the documents, and shows the record of that person on the Persons tab', async ({ page }) => {
      await page.goto('/search');

      await search(page, 'person:"Hendrick Swaardecroon"');

      await expect(resultTab(page, 'Documents')).toHaveAttribute('aria-selected', 'true');
      await expectTabsCounted(page);
      expect(await tabCount(page, 'Persons')).toBe('1');
      expect(toNumber(await tabCount(page, 'Documents'))).toBeGreaterThan(50);

      await resultTab(page, 'Persons').click();

      await expect(results(page)).toHaveCount(1);
      await expect(resultTitles(page)).toHaveText('Hendrick Swaardecroon');
      await expect(results(page).getByRole('link').first()).toHaveAttribute('href', /person:Person_26454$/);
    });

    it('shows a concept that is not in the texts on the Concepts tab, linked to its card with the definition, and 0 documents', async ({ page }) => {
      await page.goto('/search?q=concept:binna&tab=concepts');
      await expectTabsCounted(page);

      expect(await tabCount(page, 'Documents')).toBe('0');
      expect(await tabCount(page, 'Concepts')).toBe('1');
      await expect(resultTitles(page)).toHaveText('binna');
      await expect(results(page).getByRole('link')).toHaveAttribute('href', /\/hdl:20\.500\.14722\/thesaurus:77923398-/);
    });

    it('finds an occupation with its narrower occupations in the documents, the persons and the concepts', async ({ page }) => {
      await page.goto('/search?q=profession:"Military occupations"&tab=concepts');
      await expectTabsCounted(page);

      expect(toNumber(await tabCount(page, 'Documents'))).toBeGreaterThan(100_000);
      expect(toNumber(await tabCount(page, 'Persons'))).toBeGreaterThan(100_000);
      expect(toNumber(await tabCount(page, 'Concepts'))).toBeGreaterThan(50);
      expect(await tabCount(page, 'Ships')).toBe('–');
    });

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

    it('shows every tab without scrolling sideways: two next to each other', async ({ page }) => {
      await page.goto('/search?q=batavia');
      await expectTabsCounted(page);

      const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(pageWidth).toBeLessThanOrEqual(390);
      for (const label of tabLabels) {
        const box = (await resultTab(page, label).boundingBox())!;
        expect(box.x, label).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, label).toBeLessThanOrEqual(390);
      }
      const [documents, persons, places] = await Promise.all(['Documents', 'Persons', 'Places'].map((label) => resultTab(page, label).boundingBox()));
      expect(persons!.y).toBe(documents!.y);
      expect(places!.y).toBeGreaterThan(documents!.y);

      await resultTab(page, 'Ships').click();

      await expectUrlParams(page, { tab: 'ships' });
      await expect(resultTitles(page).first()).toHaveText('Batavia');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    });
  });
});
