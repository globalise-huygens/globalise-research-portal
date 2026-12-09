import { expect, test as it, type Locator, type Page, type Route } from '@playwright/test';
import {
  addToSearch, expectTabsCounted, facet, facetLabels, facetValue, facetValues, isServerFunction, pills, resultTab, resultTabs, results,
  search, searchField, shownTabCount, snippets, suggestionList,
} from './searchPage.ts';

const describe = it.describe;

const serverFunctions = '**/_serverFn/**';
const noAnswer = 'No answer within ten seconds.';
// Ten seconds, and the room that a page needs when many tests run at once
const notLongAfter = 13;

// A request that gets no answer: the server never says anything
const hang = () => new Promise<void>(() => undefined);

// Lets the requests of one server function of the search package hang or fail, and the others through
async function routeServerFunction(page: Page, file: string, handle: (route: Route) => Promise<void>) {
  await page.route(serverFunctions, (route) => (isServerFunction(route.request().url(), file) ? handle(route) : route.fallback()));
}

// Lets the requests through again, also the ones that still hang
const answerAgain = (page: Page) => page.unrouteAll({ behavior: 'ignoreErrors' });

// How long after `since` the message is on the page, in seconds
async function secondsUntil(message: Locator, since: number): Promise<number> {
  await expect(message).toBeVisible({ timeout: 15_000 });
  return (Date.now() - since) / 1000;
}

const retry = (message: Locator) => message.getByRole('button', { name: 'Try again' });

// The messages on the page that say something; the page also has places for messages that are empty
const messages = (page: Page) => page.getByRole('alert').filter({ hasText: /\S/ });

// No request of the search page takes more than ten seconds without a message, and a request that
// failed says so with a way to send it again (task 12)
describe('requests', () => {
  describe('that get no answer', () => {
    it('are stopped after ten seconds, with a message and "Try again": the results, the filters and the tabs', async ({ page }) => {
      await page.route(serverFunctions, hang);
      const asked = page.waitForRequest((request) => isServerFunction(request.url(), 'search'));
      await page.goto('/search?q=paard');
      await asked;
      const since = Date.now();
      const ofResults = page.getByTestId('results-of-tab').getByRole('alert').filter({ hasText: noAnswer });

      // Not before the ten seconds are over, and not long after
      await page.waitForTimeout(8000);
      await expect(messages(page)).toHaveCount(0);
      const seconds = await secondsUntil(ofResults, since);
      expect(seconds).toBeGreaterThan(9);
      expect(seconds).toBeLessThan(notLongAfter);
      // In the vermilion that the viewer has for an error, with a button as the viewer's "Dismiss"
      // (Lodewijk, 8 December: "Try again" was a turquoise link)
      await expect(ofResults).toHaveCSS('color', 'rgb(255, 118, 100)');
      await expect(retry(ofResults)).toHaveCSS('color', 'rgb(255, 255, 255)');
      await expect(retry(ofResults)).toHaveClass(/tool-button/);

      for (const label of facetLabels) {
        await expect(facet(page, label).getByRole('alert')).toContainText(noAnswer);
      }
      const ofTabs = resultTabs(page).locator('..').getByRole('alert').filter({ hasText: 'The number of results per tab could not be loaded.' });
      await expect(ofTabs).toBeVisible();

      // Each message sends its own request again
      await answerAgain(page);
      await retry(ofResults).click();
      await expect(results(page)).toHaveCount(10);
      await retry(facet(page, 'Archive').getByRole('alert')).click();
      await expect(facetValue(page, 'Archive', 'Deel II Kamer Zeeland')).toBeVisible();
      await retry(ofTabs).click();
      await expect(resultTabs(page)).toContainText(/Documents \([\d,]+\)/);
      await expect(ofTabs).toHaveCount(0);
    });

    it('are stopped after ten seconds for the snippets of a document', async ({ page }) => {
      await routeServerFunction(page, 'documentSnippets', hang);
      const asked = page.waitForRequest((request) => isServerFunction(request.url(), 'documentSnippets'));
      await page.goto('/search?q=paard');
      await asked;
      const since = Date.now();
      const message = results(page).first().getByRole('alert').filter({ hasText: 'The snippets of this document could not be loaded.' });

      const seconds = await secondsUntil(message, since);
      expect(seconds).toBeGreaterThan(9);
      expect(seconds).toBeLessThan(notLongAfter);

      await answerAgain(page);
      await retry(message).click();
      await expect(results(page).first().getByTestId('snippet').first()).toContainText(/pa[ae]r[dt]/i);
    });

    it('leave the search bar as it is when they are for its suggestions', async ({ page }) => {
      await routeServerFunction(page, 'suggest', hang);
      await page.goto('/search');

      await searchField(page).click();
      await page.keyboard.type('swaard');
      await page.waitForTimeout(1000);

      // No list, nothing that waits, and Enter searches the word
      await expect(suggestionList(page)).toHaveCount(0);
      await expect(messages(page)).toHaveCount(0);
      await page.keyboard.press('Enter');
      // The word or a spelling variant of it
      await expect(snippets(page).first()).toContainText(/swaar[dt]/i);
    });

    it('are stopped after ten seconds for the hits of a search in the viewer, which then shows the document', async ({ page }) => {
      await routeServerFunction(page, 'highlightDocument', hang);
      const asked = page.waitForRequest((request) => isServerFunction(request.url(), 'highlightDocument'));
      // The time is that of the request: the viewer is busy drawing its scans, and shows its
      // message when it gets to it
      const stopped = page.waitForEvent('requestfailed', {
        predicate: (request) => isServerFunction(request.url(), 'highlightDocument'), timeout: 20_000,
      });
      await page.goto('/hdl:20.500.14722/inventory:3025/0259-0892?q=Batavia&snippet=Batavia');
      await asked;
      const since = Date.now();

      await stopped;
      const seconds = (Date.now() - since) / 1000;
      expect(seconds).toBeGreaterThan(9);
      expect(seconds).toBeLessThan(notLongAfter);
      await expect(page.getByRole('alert').filter({ hasText: 'Search result could not be located' })).toBeVisible();
      await expect(page.locator('.fallback-page')).toHaveCount(0);
    });
  });

  describe('that fail', () => {
    it('are sent again by the page itself: a request that fails once is not seen', async ({ page }) => {
      let failed = 0;
      await routeServerFunction(page, 'search', (route) => (failed++ === 0 ? route.abort() : route.fallback()));

      await page.goto('/search?q=paard');

      await expect(results(page)).toHaveCount(10);
      expect(failed).toBeGreaterThan(1);
      await expect(messages(page)).toHaveCount(0);
    });

    it('are not sent again when the server answered with an error: the message is there at once', async ({ page }) => {
      const sent: string[] = [];
      await routeServerFunction(page, 'search', async (route) => {
        sent.push(route.request().url());
        await route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
      });
      const asked = page.waitForRequest((request) => isServerFunction(request.url(), 'search'));
      await page.goto('/search?q=paard');
      await asked;
      const since = Date.now();
      const message = page.getByRole('tabpanel').getByRole('alert').filter({ hasText: 'This search could not be run.' });

      expect(await secondsUntil(message, since)).toBeLessThan(2);
      // Long enough for a retry, which comes a second after a failure
      await page.waitForTimeout(1500);
      expect(sent).toHaveLength(1);
    });

    it('say so when the browser itself is offline, and are sent again with "Try again" once it is back', async ({ page, context }) => {
      await page.goto('/search?q=paard');
      await expect(results(page)).toHaveCount(10);

      await context.setOffline(true);
      // In quotes: a search without spelling variants, which are asked of another server
      await search(page, '"ezel"');
      const since = Date.now();
      const message = page.getByRole('tabpanel').getByRole('alert').filter({ hasText: 'This search could not be run.' });

      // The browser does not wait for the network without a word
      expect(await secondsUntil(message, since)).toBeLessThan(5);

      await context.setOffline(false);
      await retry(message).click();
      await expect(snippets(page).first()).toContainText(/ezel/i);
    });

    it('say so within a few seconds when they keep failing, with "Try again"', async ({ page }) => {
      await page.route(serverFunctions, (route) => route.abort());
      const asked = page.waitForRequest((request) => isServerFunction(request.url(), 'search'));
      await page.goto('/search?q=paard');
      await asked;
      const since = Date.now();
      const message = page.getByRole('tabpanel').getByRole('alert').filter({ hasText: 'This search could not be run.' });

      // Three times, a second apart
      expect(await secondsUntil(message, since)).toBeLessThan(5);
      await expect(retry(message)).toBeVisible();
      for (const label of facetLabels) {
        await expect(retry(facet(page, label).getByRole('alert').filter({ hasText: 'This filter could not be loaded.' }))).toBeVisible();
      }
    });
  });

  // The server in front of the index takes a request of some 10,000 bytes, and answers a larger
  // one with an error page of its own (DECISIONS.md, task 22). When it takes more again, the last
  // of these tests fails: then `maxRequestBytes` is the number to change, and that test can go
  describe('that would be larger than the search server takes', () => {
    const tooLarge = 'This search is too large for the search server.';

    // What Lodewijk saw on 9 December: a tab without a search asks for all values of its filters
    for (const [tab, labels] of Object.entries({ persons: ['Place', 'Occupation', 'Status'], polities: ['Place', 'Ruler', 'Polity type'] })) {
      it(`are sent in parts for the filters of a tab without a search: the ${tab}`, async ({ page }) => {
        await page.goto(`/search?tab=${tab}`);
        await expectTabsCounted(page);

        for (const label of labels) {
          await expect(facetValues(page, label).first(), label).toBeVisible();
        }
        await expect(messages(page)).toHaveCount(0);
        await expect(page.getByText('Internal Server Error')).toHaveCount(0);
      });
    }

    it('are sent in parts for the globe of the persons, with the thousands of birthplaces that have no record', async ({ page }) => {
      await page.goto('/search?tab=persons');
      const globe = facet(page, 'Map').getByTestId('results-globe');

      await expect(globe.locator('canvas')).toBeVisible();
      expect(Number(await globe.getAttribute('data-places'))).toBeGreaterThan(5000);
    });

    it('are not sent for the one search that can’t be made smaller, which says so; the other tabs are counted', async ({ page }) => {
      // The top of the occupations has some 600 occupations below it, and the documents are
      // searched for each of them in their text
      await page.goto('/search?tab=persons');
      await expectTabsCounted(page);
      await addToSearch(facet(page, 'Occupation').getByRole('row', { name: 'occupations by activity group', exact: true })).click();
      await expect(pills(page)).toHaveText([/occupations by activity group/]);
      await expectTabsCounted(page);

      // The persons have the group in the ways to their occupations: one value
      expect(await shownTabCount(page, 'Persons')).toMatch(/\d/);
      expect(await shownTabCount(page, 'Documents')).toBe('?');

      await resultTab(page, 'Documents').click();
      await expect(page.getByTestId('results-of-tab').getByRole('alert').filter({ hasText: tooLarge })).toContainText('Pick a narrower concept');
      // The filters are counted for the same search: each says the same
      for (const label of facetLabels) {
        await expect(facet(page, label).getByRole('alert')).toContainText(tooLarge);
      }
      await expect(page.getByText('Internal Server Error')).toHaveCount(0);
    });

    it('find the documents of a group of occupations below the top', async ({ page }) => {
      await page.goto('/search?tab=persons');
      await expectTabsCounted(page);
      const top = facet(page, 'Occupation').getByRole('row', { name: 'occupations by activity group', exact: true });
      await top.locator('button[slot="chevron"]').click();
      await addToSearch(facet(page, 'Occupation').getByRole('row', { name: 'commerce and finance', exact: true })).click();
      await expect(pills(page)).toHaveText([/commerce and finance/]);
      await expectTabsCounted(page);

      expect(await shownTabCount(page, 'Documents')).toMatch(/\d/);
      await resultTab(page, 'Documents').click();
      await expect(results(page)).toHaveCount(10);
    });
  });
});
