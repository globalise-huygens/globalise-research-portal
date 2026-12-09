import { expect, test as it, type Locator } from '@playwright/test';
import {
  currentSuggestion, expectUrlParams, pills, queryProblems, results, searchField, suggestionHeadings, suggestionList, suggestions,
  treeSuggestions, typeForSuggestions,
} from './searchPage.ts';

const describe = it.describe;

const serverFunctions = '**/_serverFn/**';

// The suggestions of task 5: what the search bar offers while a query is typed.
describe('suggestions', () => {
  it.beforeEach(async ({ page }) => {
    await page.goto('/search');
    await expect(results(page)).toHaveCount(10);
  });

  describe('for a word', () => {
    it('offers the word itself first, then the persons with their documents, and "any person whose name contains"', async ({ page }) => {
      await typeForSuggestions(page, 'swaard');

      await expect(suggestions(page).first()).toContainText('Search for the word “swaard”');
      await expect(suggestionHeadings(page).first()).toHaveText('Persons');
      await expect(suggestions(page).nth(1)).toContainText('Hendrick Swaardecroon');
      await expect(suggestions(page).nth(1)).toContainText(/\d+ documents/);
      await expect(suggestions(page, 'Any person whose name contains “swaard”')).toContainText('person:swaard');
    });

    it('leaves out the groups without a match', async ({ page }) => {
      await typeForSuggestions(page, 'swaard');

      const headings = await suggestionHeadings(page).allInnerTexts();
      expect(headings.map((heading) => heading.toLowerCase())).not.toContain('places');
      expect(headings.length).toBe(new Set(headings).size);
    });

    it('offers persons, places, ships, organisations, polities and document titles', async ({ page }) => {
      await typeForSuggestions(page, 'batav');

      // Polities too, when one is called so; which ones are depends on the reference data
      const headings = await suggestionHeadings(page).allInnerTexts();
      expect(headings.map((heading) => heading.toLowerCase()))
        .toEqual(expect.arrayContaining(['persons', 'places', 'ships', 'organisations', 'document titles']));
    });

    it('offers polities', async ({ page }) => {
      await typeForSuggestions(page, 'mataram');

      await expect(suggestionHeadings(page).filter({ hasText: 'Polities' })).toBeVisible();
      await expect(suggestions(page, 'Mataram').first()).toContainText(/[\d,]+ documents/);
    });

    it('goes on after a part of the query that is no word, such as "any ship"', async ({ page }) => {
      await typeForSuggestions(page, 'ship');
      await suggestions(page, 'Any ship').click();
      await expect(searchField(page)).toHaveText(/^ship:\*\s*$/);

      await page.keyboard.type('batav');

      await expect(suggestions(page, 'Jakarta')).toBeVisible();
      await suggestions(page, 'Jakarta').click();
      await expect(searchField(page)).toContainText('ship:*');
      await expect(pills(page)).toHaveText(/Jakarta/);
    });

    it('offers nothing inside a phrase', async ({ page }) => {
      await searchField(page).click();
      await page.keyboard.type('"generale batav');
      await page.waitForTimeout(1200);

      await expect(suggestionList(page)).toHaveCount(0);
    });

    it('offers concepts of the thesaurus and events', async ({ page }) => {
      await typeForSuggestions(page, 'koopman');
      await expect(suggestionHeadings(page).filter({ hasText: 'Concepts' })).toBeVisible();

      await searchField(page).fill('');
      await typeForSuggestions(page, 'betaling');
      await expect(suggestions(page, 'Event: Payment')).toContainText(/\d+ documents/);
      await expect(suggestions(page, 'Event: Possession, trade, finances')).toBeVisible();
    });

    it('shows the preferred label, with the name that matched next to it', async ({ page }) => {
      await typeForSuggestions(page, 'batav');

      // The record of Batavia has "Jakarta" as its preferred label
      await expect(suggestions(page, 'Jakarta')).toContainText('Batavia');
    });

    it('works with accented letters', async ({ page }) => {
      await typeForSuggestions(page, 'perzië');

      await expect(suggestions(page, 'Persia')).toContainText('Perzië');
    });
  });

  describe('for the name of a field', () => {
    it('offers "Any person" and the ways to search for persons', async ({ page }) => {
      await typeForSuggestions(page, 'person');

      for (const way of ['Person by name', 'Person by occupation', 'Person by status', 'Person by ethno-religious appellation', 'Any person']) {
        await expect(suggestions(page, way)).toBeVisible();
      }
    });

    it('offers "Any ship", and writes it in the bar when it is picked', async ({ page }) => {
      await typeForSuggestions(page, 'ship');

      await suggestions(page, 'Any ship').click();

      await expect(searchField(page)).toHaveText(/^ship:\*\s*$/);
    });

    it('goes on with the suggestions of a field after it is picked', async ({ page }) => {
      await typeForSuggestions(page, 'person');

      await suggestions(page, 'Person by occupation').click();

      await expect(searchField(page)).toHaveText('profession:');
      await expect(suggestionHeadings(page).filter({ hasText: 'Occupations' })).toBeVisible();
    });
  });

  describe('after a field', () => {
    it('offers only the suggestions of that field', async ({ page }) => {
      await typeForSuggestions(page, 'person:batav');
      // And the line for a longer list, under its own heading
      await expect(suggestionHeadings(page)).toHaveText(['Persons', 'More']);

      await searchField(page).fill('');
      await typeForSuggestions(page, 'concept:koopman');
      await expect(suggestionHeadings(page).first()).toHaveText('Concepts');
      await expect(suggestionHeadings(page).filter({ hasText: /Persons|Places|Document titles/ })).toHaveCount(0);

      await searchField(page).fill('');
      await typeForSuggestions(page, 'event:bet');
      await expect(suggestionHeadings(page).first()).toHaveText('Events');
      await expect(suggestions(page, 'Payment').first()).toBeVisible();
    });

    // The design colleague, 7 December: a list had ten suggestions, and no way to the others
    it('gives a longer list with "Show more suggestions", which goes on where the shorter one ended, and scrolls', async ({ page }) => {
      await typeForSuggestions(page, 'person:jan');
      const persons = suggestions(page).filter({ has: page.locator('.cm-completionDetail', { hasText: /documents$/ }) });
      const more = suggestions(page, 'Show more suggestions');
      await expect(persons).toHaveCount(10);
      const documents = async () => (await persons.locator('.cm-completionDetail').allInnerTexts()).map((text) => Number(text.replace(/\D/g, '')));
      const mostBefore = (await documents())[0];

      await more.click();

      // Three times as many, of three times as many records that were looked at: still the ones
      // that are found most first, and none of them fewer than before. The line where the
      // shorter list ended is selected, and in view
      await expect(persons).toHaveCount(30);
      const counts = await documents();
      expect(counts).toEqual([...counts].sort((a, b) => b - a));
      expect(counts[0]).toBeGreaterThanOrEqual(mostBefore);
      await expect.poll(() => persons.evaluateAll((options) => options.findIndex((option) => option.getAttribute('aria-selected') === 'true'))).toBe(10);
      await expect(persons.nth(10)).toBeInViewport();
      // The list is longer than its frame, and scrolls in it
      const list = suggestionList(page);
      expect(await list.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeGreaterThan(100);

      // Once more, with the keyboard: 90, which is where it stops
      await more.scrollIntoViewIfNeeded();
      await more.hover();
      await more.click();
      await expect(persons).toHaveCount(90);
      await expect(more).toHaveCount(0);

      // Typing on is a new, short list
      await page.keyboard.type('s');
      await expect(persons).not.toHaveCount(90);
      await expect.poll(() => persons.count()).toBeLessThanOrEqual(10);
    });

    it('offers more suggestions for a word too: more per group', async ({ page }) => {
      await typeForSuggestions(page, 'batav');
      const ofPersons = suggestions(page).filter({ has: page.locator('.cm-completionDetail', { hasText: /documents$/ }) });
      const before = await ofPersons.count();

      await suggestions(page, 'Show more suggestions').click();

      await expect.poll(() => ofPersons.count()).toBeGreaterThan(before);
    });

    it('shows a concept with its English label, the Dutch one next to it, and its counts', async ({ page }) => {
      await typeForSuggestions(page, 'profession:koopman');

      // The match; the concept is also a line of the tree under the matches
      const merchant = suggestions(page, 'merchant (voc)').first();
      await expect(merchant).toContainText('koopman (voc)');
      await expect(merchant).toContainText(/[\d,]+ documents · [\d,]+ persons/);
    });

    it('searches with Enter after a field without a value, and writes nothing else in the bar', async ({ page }) => {
      await typeForSuggestions(page, 'person:');
      await expect(suggestions(page, 'Person by occupation')).toBeVisible();

      await page.keyboard.press('Enter');

      await expect(searchField(page)).toHaveText('person:');
      await expect(queryProblems(page)).toContainText('Put a value after “person:”');
    });

    it('has no list after a field without suggestions', async ({ page }) => {
      await searchField(page).click();
      await page.keyboard.type('year:');
      await page.waitForTimeout(1200);

      await expect(suggestionList(page)).toHaveCount(0);
    });

    it('leaves out a concept that no document or person has, except after concept:, where it is marked', async ({ page }) => {
      await typeForSuggestions(page, 'concept:binna');
      await expect(suggestions(page, 'binna')).toContainText('thesaurus only');

      await searchField(page).fill('');
      await searchField(page).click();
      await page.keyboard.type('profession:binna');
      await page.waitForTimeout(1500);
      await expect(suggestionList(page)).toHaveCount(0);
    });
  });

  // Lodewijk, 4 December: a smaller list
  it('lists the suggestions in the letters of the bar, with what is said about them a size smaller', async ({ page }) => {
    await typeForSuggestions(page, 'profession:koopman');
    const sizeOf = (part: Locator) => part.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
    const match = suggestions(page, 'merchant (voc)').first();

    const label = await sizeOf(match.locator('.cm-completionLabel'));
    expect(label).toBe(await sizeOf(searchField(page)));
    expect(await sizeOf(match.locator('.cm-completionDetail'))).toBeLessThan(label);
    expect(await sizeOf(match.locator('.cm-suggestion-note'))).toBeLessThan(label);
  });

  describe('the hierarchy of concepts and events', () => {
    it('shows where a concept sits, and offers the concepts above and below the best match with their counts', async ({ page }) => {
      await typeForSuggestions(page, 'profession:koopman');

      await expect(suggestions(page, 'merchant (voc)').first()).toContainText('occupations by activity group › commerce and finance › commerce › merchant');
      await expect(suggestionHeadings(page).filter({ hasText: 'Where “merchant” sits' })).toBeVisible();
      await expect(treeSuggestions(page, 'commerce and finance')).toContainText(/[\d,]+ documents/);
      await expect(currentSuggestion(page)).toContainText('merchant');
      await expect(treeSuggestions(page, 'merchant (voc)')).toContainText(/[\d,]+ documents/);
    });

    it('shows the tree with an indent per level: each concept under the one above it', async ({ page }) => {
      await typeForSuggestions(page, 'profession:koopman');
      const indentOf = (line: Locator) => line.locator('.cm-suggestion-indent').evaluate((indent) => indent.getBoundingClientRect().width);

      const indents = await Promise.all(['occupations by activity group', 'commerce and finance', 'commerce', 'merchant', 'merchant (voc)']
        .map((label) => indentOf(treeSuggestions(page, label))));

      expect(indents[0]).toBe(0);
      for (const [index, indent] of indents.entries()) {
        expect(indent, String(index)).toBe(index * indents[1]);
      }
      // The label of a line of the tree starts further in than that of the line above it
      const start = async (label: string) => (await treeSuggestions(page, label).locator('.cm-completionLabel').boundingBox())!.x;
      expect(await start('merchant')).toBeGreaterThan(await start('commerce'));
      expect(await start('merchant (voc)')).toBeGreaterThan(await start('merchant'));
      // A line of the tree does not repeat the path that the tree shows
      await expect(treeSuggestions(page, 'merchant (voc)')).not.toContainText('›  commerce');
      await expect(treeSuggestions(page, 'merchant (voc)').locator('.cm-suggestion-note')).toHaveText('koopman (voc)');
    });

    it('shows each path of a concept with more than one', async ({ page }) => {
      await typeForSuggestions(page, 'profession:matroos');

      // A sailor is a maritime occupation and a rank; a junior sailor is below a sailor, and a junior rank
      await expect(suggestions(page, 'sailor').first()).toContainText(/maritime occupations · rank/);
      await expect(suggestions(page, 'junior sailor').first()).toContainText(/maritime occupations › sailor · rank › junior- · \+1 more/);
    });

    it('makes a pill of a broader concept, which finds more than the concept itself', async ({ page }) => {
      await typeForSuggestions(page, 'profession:koopman');

      await treeSuggestions(page, 'commerce and finance').click();
      await expect(pills(page)).toContainText('commerce and finance');
      await page.keyboard.press('Enter');

      await expect(results(page)).toHaveCount(10);
      await expectUrlParams(page, { q: expect.stringMatching(/^@\{profession\|thesaurus%3A[\w-]+\|commerce%20and%20finance\}$/) as unknown as string });
    });

    it('opens what is below a concept with →, and goes up a level with ←', async ({ page }) => {
      await typeForSuggestions(page, 'profession:koopman');

      await page.keyboard.press('ArrowDown');
      await expect(suggestions(page).nth(1)).toHaveAttribute('aria-selected', 'true');
      await page.keyboard.press('ArrowRight');

      await expect(suggestionHeadings(page)).toHaveText(['Where “merchant” sits']);
      await expect(currentSuggestion(page)).toContainText('merchant');
      await expect(treeSuggestions(page, 'merchant (voc)')).toBeVisible();
      // The bar still has what was typed
      await expect(searchField(page)).toHaveText('profession:koopman');

      await page.waitForTimeout(150);
      await page.keyboard.press('ArrowLeft');

      // One level up: commerce, with merchant below it
      await expect(suggestionHeadings(page)).toHaveText(['Where “commerce” sits']);
      await expect(treeSuggestions(page, 'merchant')).toBeVisible();
    });

    it('opens what is below a concept with its button, and makes a pill of what is picked there', async ({ page }) => {
      await typeForSuggestions(page, 'profession:koopman');

      await suggestions(page, 'merchant').first().locator('.cm-suggestion-open').click();
      await expect(suggestionHeadings(page)).toHaveText(['Where “merchant” sits']);
      await treeSuggestions(page, 'merchant (voc)').click();

      await expect(pills(page)).toContainText('merchant (voc)');
      await expect(searchField(page)).not.toContainText('koopman');
    });

    it('replaces only the word that the list was for, when a level is opened and picked', async ({ page }) => {
      await typeForSuggestions(page, 'peper koopman');

      await suggestions(page, 'merchant').locator('.cm-suggestion-open').click();
      await currentSuggestion(page).click();

      await expect(pills(page)).toHaveText(/merchant/);
      await expect(searchField(page)).toContainText('peper');
      await expect(searchField(page)).not.toContainText('koopman');
    });

    it('goes back to the list for the text when what was opened is closed', async ({ page }) => {
      await typeForSuggestions(page, 'profession:koopma');
      await suggestions(page, 'merchant').first().locator('.cm-suggestion-open').click();
      // The opened list is the tree alone
      await expect(suggestionHeadings(page)).toHaveText(['Where “merchant” sits']);

      await page.keyboard.press('Escape');
      await expect(suggestionList(page)).toHaveCount(0);
      await page.keyboard.type('n');

      // The matches again, with the tree of the best one under them
      await expect(suggestionHeadings(page).first()).toHaveText('Occupations');
    });

    it('offers an event with its category, and the event types of a category', async ({ page }) => {
      await typeForSuggestions(page, 'event:betaling');
      await expect(suggestions(page, 'Payment').first()).toContainText('Possession, trade, finances');
      await expect(treeSuggestions(page, 'Possession, trade, finances')).toContainText(/[\d,]+ documents/);
      await expect(currentSuggestion(page)).toContainText('Payment');

      await searchField(page).fill('');
      await typeForSuggestions(page, 'event:');
      await expect(suggestions(page, 'Possession, trade, finances')).toContainText('Bezit, handel, financiën');
      await suggestions(page, 'Possession, trade, finances').locator('.cm-suggestion-open').click();

      await expect(treeSuggestions(page, 'Payment')).toContainText(/[\d,]+ documents/);
      await expect(treeSuggestions(page, 'Purchase')).toBeVisible();
      // A static event says that it is one
      await expect(treeSuggestions(page, 'Possession')).toContainText('static event');
    });

    it('starts at the top of the occupations after profession:', async ({ page }) => {
      await typeForSuggestions(page, 'profession:');

      // The group at the top says its persons only: the search server does not take the search
      // that counts its documents, with every occupation below it (DECISIONS.md, task 22)
      await expect(suggestions(page, 'occupations by activity group')).toContainText(/[\d,]+ (documents|persons)/);
      await expect(suggestions(page, 'Any occupation')).toContainText('profession:*');
    });
  });

  describe('names with spaces, and picking', () => {
    it('keeps narrowing over a space, and makes a pill with Enter', async ({ page }) => {
      await typeForSuggestions(page, 'hendrick swaa');
      await expect(suggestions(page, 'Hendrick Swaardecroon')).toBeVisible();

      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');

      await expect(pills(page)).toHaveText(/Hendrick Swaardecroon/);
      await expect(searchField(page)).not.toContainText('hendrick swaa');
    });

    it('makes a pill with Tab, and with a click', async ({ page }) => {
      await typeForSuggestions(page, 'hendrick swaa');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Tab');
      await expect(pills(page)).toHaveCount(1);
      await expect(searchField(page)).toBeFocused();

      await typeForSuggestions(page, 'zeeland');
      await suggestions(page).nth(1).click();
      await expect(pills(page)).toHaveCount(2);
    });

    it('finds the documents of a picked person', async ({ page }) => {
      await typeForSuggestions(page, 'swaard');
      await suggestions(page, 'Hendrick Swaardecroon').click();
      await page.keyboard.press('Enter');

      await expectUrlParams(page, { q: '@{person|person%3APerson_26454|Hendrick%20Swaardecroon}' });
      await expect(results(page)).toHaveCount(10);
    });

    it('searches the words as they are with Enter, when no suggestion is chosen', async ({ page }) => {
      await typeForSuggestions(page, 'hendrick swaa');

      await page.keyboard.press('Enter');

      await expectUrlParams(page, { q: 'hendrick swaa' });
      await expect(pills(page)).toHaveCount(0);
      await expect(suggestionList(page)).toHaveCount(0);
    });

    it('ends a name with Escape: the words stay plain words', async ({ page }) => {
      await typeForSuggestions(page, 'hendrick swaa');

      await page.keyboard.press('Escape');

      await expect(suggestionList(page)).toHaveCount(0);
      await expect(searchField(page)).toHaveText(/^hendrick\s*and\s*swaa$/);
    });

    it('closes the list, and keeps the text, with Escape while the list is being refreshed', async ({ page }) => {
      await typeForSuggestions(page, 'hendrick swaa');

      await page.keyboard.type('r');
      await page.keyboard.press('Escape');

      await expect(suggestionList(page)).toHaveCount(0);
      await expect(searchField(page)).toHaveText(/^hendrick\s*and\s*swaar$/);
    });

    it('ends a name with a space when nothing matches any more', async ({ page }) => {
      await typeForSuggestions(page, 'hendrick swaa');

      // No name has "hendrick swaaxq", and nothing is called "swaaxq"
      await page.keyboard.type('xq ');

      await expect(suggestionList(page)).toHaveCount(0);
      await page.waitForTimeout(1200);
      await expect(suggestionList(page)).toHaveCount(0);
      await expect(searchField(page)).toHaveText(/^hendrick\s*and\s*swaaxq\s*$/);
    });

    it('suggests for the last word when the words together are no name', async ({ page }) => {
      await typeForSuggestions(page, 'peper swaard');

      await suggestions(page, 'Hendrick Swaardecroon').click();

      // Only "swaard" became the pill
      await expect(searchField(page)).toContainText('peper');
      await expect(pills(page)).toHaveText(/Hendrick Swaardecroon/);
    });
  });

  describe('speed and order', () => {
    it('shows the suggestions within half a second after the typing stops, for a text that was asked before', async ({ page }) => {
      // A first lookup of a name can take longer than half a second on the server (DECISIONS.md,
      // decision 69). This measures the wait after the last key and the list itself
      await typeForSuggestions(page, 'swaard');
      await searchField(page).fill('');
      await expect(suggestionList(page)).toHaveCount(0);

      await searchField(page).click();
      await page.keyboard.type('swaard');
      const typed = Date.now();
      await expect(suggestions(page, 'Hendrick Swaardecroon')).toBeVisible();

      expect(Date.now() - typed).toBeLessThan(500);
    });

    it('asks once for a word that is typed without a pause, not for each letter', async ({ page }) => {
      const asked: string[] = [];
      page.on('request', (request) => {
        const body = request.postData() ?? '';
        if (request.url().includes('_serverFn') && body.includes('"zeel')) {
          asked.push(body);
        }
      });

      await searchField(page).click();
      await page.keyboard.type('zeelandia', { delay: 40 });
      await expect(suggestionList(page)).toBeVisible();

      expect(asked).toHaveLength(1);
      expect(asked[0]).toContain('"zeelandia"');
    });

    it('drops a slow answer for an earlier text, and does not wait for it', async ({ page }) => {
      // The answer for "swaa" takes three seconds
      await page.route(serverFunctions, async (route) => {
        if ((route.request().postData() ?? '').includes('"swaa"')) {
          await new Promise((resolve) => { setTimeout(resolve, 3000); });
        }
        await route.fallback().catch(() => undefined);
      });

      await searchField(page).click();
      await page.keyboard.type('swaa');
      await page.waitForTimeout(500);
      await page.keyboard.type('rd');
      const typed = Date.now();

      // The list for "swaard" does not wait for the answer for "swaa"
      await expect(suggestions(page).first()).toContainText('Search for the word “swaard”');
      expect(Date.now() - typed).toBeLessThan(2000);

      // And the late answer does not replace it
      await page.waitForTimeout(3500);
      await expect(suggestions(page).first()).toContainText('Search for the word “swaard”');
      await expect(suggestions(page, 'Hendrick Swaardecroon')).toBeVisible();
    });

    it('works without suggestions when they can’t be loaded', async ({ page }) => {
      await page.route(serverFunctions, (route) => (route.request().postData()?.includes('swaard') ? route.abort() : route.fallback()));

      await searchField(page).click();
      await page.keyboard.type('swaard');
      await page.waitForTimeout(1000);

      await expect(suggestionList(page)).toHaveCount(0);
      await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toHaveCount(0);
    });
  });
});
