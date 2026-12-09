import { expect, test as it, type Locator, type Page } from '@playwright/test';
import {
  expectResultsLoaded,
  expectUrlParams,
  isSearchOfTab,
  isServerFunction,
  orderBy,
  pageNumber,
  pageSize,
  resultDates,
  resultOrder,
  resultPages,
  resultRange,
  results,
  resultSubline,
  resultTab,
  resultTitles,
  tooltip,
} from './searchPage.ts';

const describe = it.describe;

// One year, or the first and the last year with a dash between them
const years = /^\d{4}(–\d{4})?$/;
const searchRequests = (url: URL) => isServerFunction(url.href, 'search');

// The first or the last year of the date of each result that has one
async function shownYears(page: Page, which: 'first' | 'last'): Promise<number[]> {
  const dates = await resultDates(page).allInnerTexts();
  return dates.flatMap((date) => {
    const found = date.match(/\d{4}/g) ?? [];
    return found.length > 0 ? [Number(which === 'first' ? found[0] : found[found.length - 1])] : [];
  });
}

describe('result list', () => {
  describe('a row', () => {
    it('shows a document with its date, scans, where it is from, its place in the archive and its hits', async ({ page }) => {
      await page.goto('/search?q=batavia');
      const first = results(page).first();

      await expect(first.getByTestId('result-date')).toHaveText(/^(\d{1,2} \w{3} )?\d{4}/);
      await expect(resultSubline(first).first()).toHaveText(/^\d+ scans?$/);
      await expect(first.getByTestId('result-type')).toHaveText(/^document$/i);
      await expect(first.getByTestId('archive-level').first()).toHaveText('NL-HaNA 1.04.02');
      await expect(first.getByTestId('snippet').first()).toBeVisible();
      // Nothing is left of the placeholder that the list had
      await expect(page.getByText('TODO')).toHaveCount(0);
      await expect(page.locator('pre')).toHaveCount(0);
    });

    it('shows of the place of a document in the archive the first level and the last, on one line, and all of it when it is pressed', async ({ page }) => {
      await page.goto('/search?q=batavia');
      const archive = results(page).first().getByTestId('result-archive');
      await expect(archive).toBeVisible();
      const levels = archive.getByTestId('archive-level');
      const leftOut = archive.getByText('…', { exact: true });
      const widthOf = async (level: Locator) => (await level.boundingBox())!.width;

      // The archive, "…" for the levels between, and the volume
      await expect(levels.first()).toHaveText('NL-HaNA 1.04.02');
      await expect(levels.last()).toHaveText(/^\d+[A-Z]? /);
      await expect(leftOut).toBeVisible();
      expect(await levels.count()).toBeGreaterThan(3);
      expect(await widthOf(levels.nth(1))).toBeLessThanOrEqual(1);
      expect((await archive.boundingBox())?.height).toBeLessThan(24);
      // The whole path is its name, and the tooltip of every part of the line. The name is what the
      // button holds: a label next to it would not have what is read on it (speech control)
      await expect(archive).toHaveAccessibleName(/^Place in the archive: NL-HaNA 1\.04\.02 › Deel I.* › \d+[A-Z]? /);
      await expect(archive).not.toHaveAttribute('aria-label');
      // The pointer on the line shows all of it, in a tooltip as those of the viewer
      await page.mouse.move(0, 0);
      await archive.hover();
      await expect(tooltip(page)).toHaveText(/^NL-HaNA 1\.04\.02 › Deel I.* › \d+[A-Z]? /);
      await expect(archive).not.toHaveAttribute('title');
      await expect(leftOut).not.toHaveAttribute('title');

      await archive.press('Enter');

      await expect(archive).toHaveAttribute('aria-expanded', 'true');
      await expect(leftOut).toBeHidden();
      await expect(levels.nth(1)).toHaveText(/^Deel I/);
      expect(await widthOf(levels.nth(1))).toBeGreaterThan(1);
      await expect(archive).toHaveAccessibleName(/^Place in the archive: NL-HaNA 1\.04\.02 › Deel I.* › \d+[A-Z]? /);
      expect(await levels.evaluateAll((all) => all.every((level) => level.scrollWidth <= level.clientWidth))).toBe(true);
    });

    it('puts the first and the last date of a period under each other, with a dash between them', async ({ page }) => {
      await page.goto('/search?q=person:"Hendrick Swaardecroon"&tab=persons');
      const parts = results(page).first().getByTestId('result-date').locator('span');

      await expect(parts).toHaveText(['1684', '–', '1725']);
      const [first, dash, last] = await Promise.all([0, 1, 2].map((at) => parts.nth(at).boundingBox()));
      expect(dash!.y).toBeGreaterThan(first!.y);
      expect(last!.y).toBeGreaterThan(dash!.y);
      // From the left side, as the badge above them and "active" (the design colleague, 7 December)
      const badge = (await results(page).first().getByTestId('result-type').boundingBox())!;
      const label = (await results(page).first().getByTestId('result-date-label').boundingBox())!;
      for (const part of [first!, dash!, last!, label]) {
        expect(Math.abs(part.x - badge.x)).toBeLessThan(1);
      }
    });

    // Lodewijk, 8 December
    it('shows the card of the place that a document was sent from, when the pointer is on its name', async ({ page }) => {
      await page.goto('/search?q=paard');
      const settlement = results(page).first().getByTestId('result-settlement');
      await expect(settlement).toHaveText(/\S/);
      const name = (await settlement.innerText()).trim();
      // As a place in the sidebar of the viewer: its name underlined, with the icon of a place
      // after it, in the colour of the line it is in (Lodewijk, 8 December)
      const label = settlement.locator('.entity-tag .label');
      await expect(label).toHaveCSS('text-decoration-line', 'underline');
      await expect(label).toHaveCSS('text-decoration-style', 'solid');
      const icon = settlement.locator('.entity-tag .icon svg');
      await expect(icon).toBeVisible();
      expect((await icon.boundingBox())!.x).toBeGreaterThan((await label.boundingBox())!.x);
      const colour = await label.evaluate((element) => getComputedStyle(element).color);
      await expect(settlement.locator('.entity-tag .icon')).toHaveCSS('color', colour);

      await page.mouse.move(0, 0);
      await settlement.hover();

      // The card of the values of the filters and of the globe, with the place of the settlement
      const card = page.locator('.entity-preview-card');
      await expect(card.getByRole('link').first()).toHaveAttribute('href', /^\/hdl:20\.500\.14722\/place:/);
      await expect(card).toContainText(/\S/);
      // With the keyboard too: the name is a stop, and Enter opens its card
      await page.mouse.move(0, 0);
      await expect(card).toHaveCount(0);
      await settlement.focus();
      await page.keyboard.press('Enter');
      await expect(card).toBeVisible();
      await expect(results(page).first().getByTestId('result-subline')).toContainText(name);
    });

    it('shows each settlement of a document that was sent from more than one, with the card of its own place', async ({ page }) => {
      // The index joins them: `Batavia,Surat`
      await page.goto(`/search?q=${encodeURIComponent('settlement:Batavia settlement:Surat')}`);
      const settlements = results(page).first().getByTestId('result-settlement');

      await expect(settlements).toHaveCount(2);
      expect((await settlements.allInnerTexts()).map((name) => name.trim()).sort()).toEqual(['Batavia', 'Surat']);

      const card = page.locator('.entity-preview-card');
      await page.mouse.move(0, 0);
      await settlements.filter({ hasText: 'Surat' }).hover();
      await expect(card.getByRole('link').first()).toHaveAttribute('href', '/hdl:20.500.14722/place:GLOB_437');
      await page.mouse.move(0, 0);
      await expect(card).toHaveCount(0);
      await settlements.filter({ hasText: 'Batavia' }).hover();
      await expect(card.getByRole('link').first()).toHaveAttribute('href', '/hdl:20.500.14722/place:GLOB2_894_HUM_1');
    });

    it('shows the type of every result as a badge', async ({ page }) => {
      const expected = { persons: 'person', places: 'place', ships: 'ship', organisations: 'organisation', polities: 'polity', concepts: 'concept', conversions: 'conversion' };
      for (const [tab, type] of Object.entries(expected)) {
        await page.goto(`/search?tab=${tab}`);

        await expect(results(page).first().getByTestId('result-type'), tab).toHaveText(new RegExp(`^${type}$`, 'i'));
      }
    });

    // The design colleague, 7 December: as the lists of the catalog have it
    it('has the badge of the catalog: the tint of the type on dark, with the icon of the type', async ({ page }) => {
      await page.goto('/search?tab=persons');
      const badge = results(page).first().getByTestId('result-type').locator('.entity-badge');

      await expect(badge).toHaveAttribute('data-type', 'person');
      await expect(badge.locator('.icon svg')).toBeVisible();
      // Light letters on the dark tint of the type, not black on its full colour
      await expect(badge).toHaveCSS('color', 'rgb(230, 230, 230)');
      expect(await badge.evaluate((element) => getComputedStyle(element).backgroundColor)).not.toBe('rgb(230, 161, 162)');

      // A document, which the catalog has no badge for, has the same badge with its own icon
      await page.goto('/search?q=batavia');
      await expect(results(page).first().getByTestId('result-type').locator('.entity-badge .icon svg')).toBeVisible();
    });

    it('sets a result in the sans, its title too', async ({ page }) => {
      await page.goto('/search?q=batavia');
      const first = results(page).first();
      const fontOf = (name: string) => first.getByTestId(name).first().evaluate((element) => getComputedStyle(element).fontFamily);

      for (const part of ['result-title', 'result-date', 'result-subline', 'result-archive', 'snippet']) {
        expect(await fontOf(part), part).toContain('Noto Sans');
      }
      expect(await page.getByTestId('result-range').evaluate((element) => getComputedStyle(element).fontFamily)).toContain('Noto Sans');
    });

    it('opens the viewer from the title of a document, with the search', async ({ page }) => {
      await page.goto('/search?q=batavia');

      await results(page).first().getByRole('heading').getByRole('link').click();

      await expect(page).toHaveURL(/\/hdl:20\.500\.14722\/inventory:[^?]+\?.*q=batavia/);
    });

    it('shows a person by the first name, with the years and the occupations and statuses, three at most', async ({ page }) => {
      await page.goto('/search?q=person:"Hendrick Swaardecroon"&tab=persons');
      const person = results(page).first();

      await expect(resultTitles(page)).toHaveText('Hendrick Swaardecroon');
      await expect(person.getByTestId('result-date')).toHaveText('1684–1725');
      // The years are those in which the sources say something of the person: said above them
      await expect(person.getByTestId('result-date-label')).toHaveText('active');
      const label = (await person.getByTestId('result-date-label').boundingBox())!;
      const years = (await person.getByTestId('result-date').boundingBox())!;
      expect(label.y + label.height).toBeLessThanOrEqual(years.y + 1);
      await expect(resultSubline(person)).toHaveCount(4);
      await expect(resultSubline(person).first()).toHaveText('director');
      await expect(resultSubline(person).last()).toHaveText(/^\+\d+$/);
    });

    it('shows a place with its type and what it is part of, and no date', async ({ page }) => {
      await page.goto('/search?q="Batavia Castle"&tab=places');
      const place = results(page).first();

      await expect(resultTitles(page).first()).toHaveText('Batavia Castle');
      await expect(resultSubline(place)).toHaveText(['fortifications', 'part of Jakarta']);
      await expect(place.getByTestId('result-date')).toBeEmpty();
    });

    it('names every place that a place is part of', async ({ page }) => {
      await page.goto('/search?q=Lacij&tab=places');

      // An island and a government, in the order of their names
      await expect(resultSubline(results(page).first()).last()).toHaveText('part of Banda (VOC area), Pulau Banda Besar');
    });

    it('shows a ship, an organisation and a polity with their years and their type', async ({ page }) => {
      const expected = [
        { tab: 'ships', query: 'Mijdrecht&sort=oldest', title: 'Mijdrecht' },
        { tab: 'organisations', query: 'Trincomale', title: 'Trincomale' },
        { tab: 'polities', query: 'Travancore', title: 'Travancore' },
      ];
      for (const { tab, query, title } of expected) {
        await page.goto(`/search?q=${query}&tab=${tab}`);
        const row = results(page).filter({ has: page.getByRole('heading', { name: title, exact: true }) }).first();

        await expect(row.getByTestId('result-date'), tab).toHaveText(years);
        // The years of a person, a ship and an organisation have a word above them
        await expect(row.getByTestId('result-date-label'), tab).toHaveText(tab === 'polities' ? [] : ['active']);
        await expect(resultSubline(row).first(), tab).toHaveText(/^[^:/]+$/);
      }
    });

    // Lodewijk, 4 December: the index has few of the dates of a ship, its record and its voyages have
    // them. Since 6 December the index has the dates of the voyages; some last years it still lacks
    describe('the years of a ship', () => {
      const ship = (page: Page, name: string) => results(page).filter({ has: page.getByRole('link', { name, exact: true }) }).first();
      const meerhuizen = (page: Page) => ship(page, 'Meerhuizen');
      // The index has 1680–1681 of it, its record and voyages 1680–1688
      const naaldwijk = (page: Page) => ship(page, 'Naaldwijk');

      it('are the first and the last year of its record and its voyages, under "active"', async ({ page }) => {
        // Built in 1714 and wrecked in 1730
        await page.goto('/search?q=Meerhuizen&tab=ships');
        await expect(meerhuizen(page).getByTestId('result-date-label')).toHaveText('active');
        await expect(meerhuizen(page).getByTestId('result-date')).toHaveText('1714–1730');

        // Bought in 1675 by its record, with voyages from 1652 on
        await page.goto('/search?q=Muiden&tab=ships');
        await expect(resultDates(page).filter({ hasText: '1652–1675' })).toHaveCount(1);
      });

      it('come after the list, in one request for the page', async ({ page }) => {
        const requests: string[] = [];
        page.on('request', (request) => isServerFunction(request.url(), 'activeYears') && requests.push(request.url()));

        await page.goto('/search?tab=ships&size=25');

        await expect(results(page)).toHaveCount(25);
        await expect(page.getByTestId('result-date-label')).not.toHaveCount(0);
        expect(requests).toHaveLength(1);
      });

      it('are those of the index when the records can’t be read', async ({ page }) => {
        await page.route('**/_serverFn/**', (route) => (isServerFunction(route.request().url(), 'activeYears') ? route.abort() : route.continue()));

        await page.goto('/search?q=Naaldwijk&tab=ships');

        await expect(naaldwijk(page).getByTestId('result-date')).toHaveText('1680–1681');
        await expect(naaldwijk(page).getByTestId('result-date-label')).toHaveText('active');
      });

      it('are those of the index until the records are read, and the rows stay where they are', async ({ page }) => {
        let answer: (() => void) | undefined;
        const held = new Promise<void>((resolve) => { answer = resolve; });
        await page.route('**/_serverFn/**', async (route) => {
          if (isServerFunction(route.request().url(), 'activeYears')) {
            await held;
          }
          await route.continue();
        });
        await page.goto('/search?q=Naaldwijk&tab=ships');
        await expectResultsLoaded(page);
        const tops = () => results(page).evaluateAll((rows) => rows.map((row) => Math.round(row.getBoundingClientRect().top)));

        await expect(naaldwijk(page).getByTestId('result-date')).toHaveText('1680–1681');
        const before = await tops();
        answer?.();

        await expect(naaldwijk(page).getByTestId('result-date')).toHaveText('1680–1688');
        expect(await tops()).toEqual(before);
      });

    });

    it('names the other labels of a concept under its label', async ({ page }) => {
      await page.goto('/search?q=soldier&tab=concepts');
      const soldier = results(page).filter({ has: page.getByRole('heading', { name: 'soldier', exact: true }) }).first();

      await expect(resultSubline(soldier).filter({ hasText: /^soldaat$/ })).toHaveCount(1);
      // Eight of them, and how many more there are
      await expect(resultSubline(soldier)).toHaveCount(9);
      await expect(resultSubline(soldier).last()).toHaveText(/^\+\d+$/);
    });

    it('shows a concept without other labels and a conversion by their label alone', async ({ page }) => {
      await page.goto('/search?q=concept:binna&tab=concepts');
      await expect(resultTitles(page)).toHaveText('binna');
      await expect(resultDates(page)).toBeEmpty();
      await expect(page.getByTestId('result-subline')).toHaveCount(0);

      await page.goto('/search?q=gulden&tab=conversions');
      await expect(resultTitles(page).first()).toHaveText(/gulden/);
      await expect(resultDates(page).first()).toHaveText(years);
      await expect(page.getByTestId('result-subline')).toHaveCount(0);
      await expect(results(page).first().getByRole('link')).toHaveAttribute('href', /\/hdl:20\.500\.14722\/conversion:/);
    });

    it('shows labels, never ids, on every tab', async ({ page }) => {
      for (const tab of ['persons', 'places', 'ships', 'organisations', 'polities', 'concepts', 'conversions']) {
        await page.goto(`/search?tab=${tab}&size=50`);
        await expectResultsLoaded(page);

        await expect(results(page).first(), tab).toBeVisible();
        await expect(page.getByTestId('result-page'), tab).not.toContainText(/https?:|thesaurus:|Identified by/);
      }
    });
  });

  describe('the snippets of a document', () => {
    const count = /^(\d+) of ([\d,]+)\+? snippets$/;

    // The first document of the list that has more snippets than it shows, by its place in the
    // list: what it shows changes when it is opened
    async function longDocument(page: Page) {
      await expect(page.getByTestId('more-snippets').first()).toBeVisible();
      const place = await results(page).evaluateAll((rows) => rows.findIndex((row) => row.querySelector('[data-test="more-snippets"]')));
      return results(page).nth(place);
    }

    // Lodewijk, 8 December: the list said "27 snippets" where the viewer said "29 hits"
    it('says how many hits the snippets of a document have, which is the number that the viewer counts', async ({ page }) => {
      await page.goto('/search?q=slav*+banda');
      const document = results(page).first();
      await expect(document.getByTestId('snippet-count')).toHaveText(/^3 of \d+ snippets$/);
      const snippetCount = Number(/of (\d+)/.exec(await document.getByTestId('snippet-count').innerText())![1]);
      const hitCount = Number(/^(\d+) hits$/.exec(await document.getByTestId('hit-count').innerText())![1]);

      // A snippet can have more than one hit
      expect(hitCount).toBeGreaterThanOrEqual(snippetCount);
      // Why, in a tooltip
      await page.mouse.move(0, 0);
      await document.getByTestId('hit-count').hover();
      await expect(tooltip(page)).toContainText('a snippet is a passage, and can have more than one hit');

      // All snippets: as many marked words as the line says
      while (await document.getByTestId('more-snippets').count() > 0) {
        const shown = await document.getByTestId('snippet').count();
        await document.getByTestId('more-snippets').click();
        await expect.poll(() => document.getByTestId('snippet').count()).toBeGreaterThan(shown);
      }
      expect(await document.getByTestId('snippet').locator('mark').count()).toBe(hitCount);

      // And the viewer steps through that many
      await document.getByTestId('snippet').first().click();
      await expect(page.locator('.search-hit-navigation')).toContainText(`of ${hitCount}`);
    });

    it('shows three snippets of a document at most, and says how many there are', async ({ page }) => {
      await page.goto('/search?q=batavia');
      await expect(results(page)).toHaveCount(10);
      const document = await longDocument(page);

      const perDocument = await results(page).evaluateAll((rows) => rows.map((row) => row.querySelectorAll('[data-test="snippet"]').length));
      expect(Math.max(...perDocument)).toBe(3);

      await expect(document.getByTestId('snippet-count')).toHaveText(count);
      const [, shown, total] = count.exec(await document.getByTestId('snippet-count').innerText()) ?? [];
      expect(shown).toBe('3');
      expect(Number(total)).toBeGreaterThan(3);
      // One press shows them all (Lodewijk, 8 December); a document with more than 500 gets them in parts
      await expect(document.getByTestId('more-snippets')).toHaveText(Number(total.replaceAll(',', '')) - 3 > 500 ? 'Show 500 more' : 'Show all');
    });

    it('shows all snippets of a document in place with one press, and the first three again with another', async ({ page }) => {
      await page.goto('/search?q=batavia');
      await expect(results(page)).toHaveCount(10);
      // A document of which one press shows every snippet. The count of a document comes when it is in view
      for (const row of await results(page).all()) {
        await row.scrollIntoViewIfNeeded();
      }
      await expect(page.getByTestId('more-snippets').filter({ hasText: 'Show all' }).first()).toBeVisible();
      const place = await results(page).evaluateAll((rows) => rows.findIndex((row) =>
        row.querySelector('[data-test="more-snippets"]')?.textContent.includes('Show all')));
      const document = results(page).nth(place);
      const total = Number(count.exec(await document.getByTestId('snippet-count').innerText())?.[2].replaceAll(',', ''));

      await document.getByTestId('more-snippets').click();

      await expect(document.getByTestId('snippet')).toHaveCount(total);
      const all = total.toLocaleString('en-US');
      await expect(document.getByTestId('snippet-count')).toHaveText(`${all} of ${all} snippets`);
      await expect(document.getByTestId('more-snippets')).toHaveCount(0);
      await expect(document.getByTestId('fewer-snippets')).toHaveText('Show fewer');

      await document.getByTestId('fewer-snippets').click();

      await expect(document.getByTestId('snippet')).toHaveCount(3);
      await expect(document.getByTestId('fewer-snippets')).toHaveCount(0);
      await expect(document.getByTestId('more-snippets')).toHaveText('Show all');
    });

    it('reaches every snippet of a document', async ({ page }) => {
      await page.goto('/search?q=batavia');
      const document = await longDocument(page);
      await expect(document.getByTestId('snippet-count')).toHaveText(count);
      const total = Number(count.exec(await document.getByTestId('snippet-count').innerText())?.[2].replaceAll(',', ''));

      while (await document.getByTestId('more-snippets').count() > 0) {
        await document.getByTestId('more-snippets').click();
        await expect(document.getByRole('list').filter({ has: page.getByTestId('snippet') })).toHaveAttribute('aria-busy', 'false');
      }

      await expect(document.getByTestId('snippet')).toHaveCount(total);
      const all = total.toLocaleString('en-US');
      await expect(document.getByTestId('snippet-count')).toHaveText(`${all} of ${all} snippets`);
      // The button for more is gone; the keyboard is on the one that is left
      await expect(document.getByTestId('fewer-snippets')).toBeFocused();
    });

    it('shows the first snippets of a document, in the order of its text, and keeps them', async ({ page }) => {
      // The requests for the snippets are held, to see what a row shows before and after
      const held = Promise.withResolvers<undefined>();
      await page.route((url) => isServerFunction(url.href, 'documentSnippets'), async (route) => {
        await held.promise;
        await route.continue();
      });
      await page.goto('/search?q=batavia');
      await expect(results(page).first().getByRole('heading')).toBeVisible();

      // Before: the room for the snippets, and no text that will be replaced by another
      await expect(page.getByTestId('snippet')).toHaveCount(0);
      held.resolve(undefined);

      // A document with more than three snippets, whichever it is today. By its place in the
      // list: after "Show all" it has no more to show
      const findWithMore = () => results(page).evaluateAll((rows) => rows.findIndex((row) => row.querySelector('[data-test="more-snippets"]')));
      await expect.poll(findWithMore).toBeGreaterThanOrEqual(0);
      const document = results(page).nth(await findWithMore());
      await expect(document.getByTestId('snippet')).toHaveCount(3);
      const first = await document.getByTestId('snippet').allInnerTexts();
      await document.getByTestId('more-snippets').click();
      await expect(document.getByTestId('snippet').nth(3)).toBeVisible();
      expect((await document.getByTestId('snippet').allInnerTexts()).slice(0, 3)).toEqual(first);
    });

    // A snippet is two lines on a wide screen and five or six on a phone (DECISIONS.md, decision 248)
    for (const width of [390, 768, 1024, 1440]) {
      it(`keeps the room of the snippets of a document, so that the result under it stays where it is, at ${width} px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        const held = Promise.withResolvers<undefined>();
        await page.route((url) => isServerFunction(url.href, 'documentSnippets'), async (route) => {
          await held.promise;
          await route.continue();
        });
        await page.goto('/search?q=batavia');
        const second = results(page).nth(1);
        await expect(second.getByRole('heading')).toBeVisible();
        const before = (await second.boundingBox())!.y;

        held.resolve(undefined);
        await expect(results(page).first().getByTestId('snippet').first()).toBeVisible();

        // A snippet can be a line shorter or longer than the room that was kept for it: three
        // lines of 20 px for the three snippets of a document, when each of them is
        await expect.poll(async () => Math.abs((await second.boundingBox())!.y - before)).toBeLessThanOrEqual(65);
      });
    }

    it('says on which scan each snippet is, in the order of the document', async ({ page }) => {
      await page.goto('/search?q=batavia');
      const document = await longDocument(page);
      const scans = document.getByTestId('snippet-scan');

      await expect(scans).toHaveText([/^Scan \d+$/, /^Scan \d+$/, /^Scan \d+$/]);
      const numbers = (await scans.allInnerTexts()).map((scan) => Number(scan.replace('Scan ', '')));
      expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
      // The scans of a document are in its address: …/inventory:<number>/<first>-<last>
      const [, first, last] = /\/(\d+)-(\d+)\?/.exec(await document.getByRole('heading').getByRole('link').getAttribute('href') ?? '') ?? [];
      expect(numbers[0]).toBeGreaterThanOrEqual(Number(first));
      expect(numbers[numbers.length - 1]).toBeLessThanOrEqual(Number(last));
    });

    it('has no count and no button for a document with three snippets or fewer', async ({ page }) => {
      await page.goto('/search?q=kweekeling');
      await expect(results(page).first()).toBeVisible();
      await expect(page.getByTestId('snippet-scan').first()).toHaveText(/^Scan \d+$/);

      const short = results(page).filter({ hasNot: page.getByTestId('more-snippets') }).first();
      await expect(short).toBeVisible();
      expect(await short.getByTestId('snippet').count()).toBeLessThanOrEqual(3);
      await expect(short.getByTestId('snippet-count')).toHaveCount(0);
    });

    it('says so when the snippets of a document cannot be loaded, and loads them with "Try again"', async ({ page }) => {
      const snippetRequests = (url: URL) => isServerFunction(url.href, 'documentSnippets');
      await page.route(snippetRequests, (route) => route.abort());
      await page.goto('/search?q=batavia');
      const document = results(page).first();
      const message = document.getByRole('alert').filter({ hasText: 'The snippets of this document could not be loaded.' });

      await expect(message).toBeVisible();
      await expect(document.getByRole('heading')).toBeVisible();

      await page.unroute(snippetRequests);
      await message.getByRole('button', { name: 'Try again' }).click();

      await expect(document.getByTestId('snippet')).toHaveCount(3);
    });
  });

  describe('pages', () => {
    // The browser of the scans in the viewer, for the pages (the design colleague, 7 December)
    it('shows ten results, says which, and pages through them as the viewer does through its scans', async ({ page }) => {
      await page.goto('/search?q=batavia&tab=ships');

      await expect(results(page)).toHaveCount(10);
      await expect(resultRange(page)).toHaveText(/^1–10 of \d+ ships$/);
      // "Page 1 of 9", between the buttons for the first, the one before, the next and the last
      await expect(resultPages(page)).toHaveText(/^Page\s*of \d+$/);
      await expect(pageNumber(page)).toHaveValue('1');
      expect(await resultPages(page).getByRole('button').evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label'))))
        .toEqual(['First page', 'Previous page', 'Next page', 'Last page']);
      await expect(resultPages(page).getByRole('button', { name: 'First page' })).toBeDisabled();
      await expect(resultPages(page).getByRole('button', { name: /Previous/ })).toBeDisabled();
      await expect(resultPages(page).getByRole('button', { name: /Next/ })).toBeEnabled();
      // A button says what it does in a tooltip, as in the viewer
      await page.mouse.move(0, 0);
      await resultPages(page).getByRole('button', { name: /Next/ }).hover();
      await expect(tooltip(page)).toHaveText('Go to next page');
    });

    it('goes to the last page and to the first with their buttons', async ({ page }) => {
      await page.goto('/search?q=batavia&tab=ships');
      await expect(results(page)).toHaveCount(10);
      const last = /of (\d+)$/.exec(await resultPages(page).innerText())![1];

      await resultPages(page).getByRole('button', { name: 'Last page' }).click();

      await expectUrlParams(page, { page: last });
      await expect(pageNumber(page)).toHaveValue(last);
      await expect(resultPages(page).getByRole('button', { name: /Next/ })).toBeDisabled();

      await resultPages(page).getByRole('button', { name: 'First page' }).click();

      await expectUrlParams(page, { page: null });
      await expect(resultRange(page)).toHaveText(/^1–10 of /);
    });

    it('moves the focus to the top of the list on another page, where the view goes', async ({ page }) => {
      await page.goto('/search?q=batavia&tab=ships');
      await expect(results(page)).toHaveCount(10);

      await resultPages(page).getByRole('button', { name: /Next/ }).press('Enter');

      await expect(resultRange(page)).toHaveText(/^11–20 of \d+ ships$/);
      // The line that says which results these are, on the row of the tabs, and the first result:
      // both in view, under the search bar that stays
      await expect(resultRange(page)).toBeInViewport();
      await expect(results(page).first()).toBeInViewport();
      const bar = (await page.getByTestId('search-bar').boundingBox())!;
      expect((await resultRange(page).boundingBox())!.y).toBeGreaterThanOrEqual(bar.y + bar.height);
      // The focus is at the top of the list
      expect(await page.evaluate(() => document.activeElement?.parentElement?.getAttribute('data-test'))).toBe('result-page');
      expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY');
    });

    it('does not load more results at the end of the list', async ({ page }) => {
      await page.goto('/search?q=batavia');
      await expect(results(page)).toHaveCount(10);

      await pageSize(page, 10).scrollIntoViewIfNeeded();
      await page.mouse.wheel(0, 100_000);
      await page.waitForTimeout(1000);

      await expect(results(page)).toHaveCount(10);
    });

    it('goes to the next page and back, with the page in the url', async ({ page }) => {
      await page.goto('/search?q=batavia&tab=ships');
      await expect(results(page)).toHaveCount(10);
      const firstPage = await resultTitles(page).allInnerTexts();
      const firstLinks = await results(page).getByRole('link').evaluateAll((links) => links.map((link) => link.getAttribute('href')));

      await resultPages(page).getByRole('button', { name: /Next/ }).click();

      await expectUrlParams(page, { q: 'batavia', tab: 'ships', page: '2' });
      await expect(resultRange(page)).toHaveText(/^11–20 of \d+ ships$/);
      await expectResultsLoaded(page);
      const secondLinks = await results(page).getByRole('link').evaluateAll((links) => links.map((link) => link.getAttribute('href')));
      expect(secondLinks.filter((link) => firstLinks.includes(link))).toEqual([]);

      await resultPages(page).getByRole('button', { name: /Previous/ }).click();

      await expectUrlParams(page, { page: null });
      await expect(resultTitles(page)).toHaveText(firstPage);
    });

    it('opens the page of the url, and another page by its number', async ({ page }) => {
      await page.goto('/search?q=batavia&tab=persons&page=3');

      await expect(resultRange(page)).toHaveText(/^21–30 of /);
      await expect(pageNumber(page)).toHaveValue('3');

      // The number of the page is a field: another number and Enter open that page
      await pageNumber(page).fill('5');
      await pageNumber(page).press('Enter');

      await expectUrlParams(page, { page: '5' });
      await expect(resultRange(page)).toHaveText(/^41–50 of /);
    });

    it('shows 25 or 50 results on a page when asked, from the first page on', async ({ page }) => {
      await page.goto('/search?q=batavia&tab=ships&page=2');
      await expect(results(page)).toHaveCount(10);

      await pageSize(page, 25).click();

      await expectUrlParams(page, { size: '25', page: null, tab: 'ships' });
      await expect(results(page)).toHaveCount(25);
      await expect(resultRange(page)).toHaveText(/^1–25 of /);

      await pageSize(page, 50).click();
      await expect(results(page)).toHaveCount(50);

      await pageSize(page, 10).click();
      await expectUrlParams(page, { size: null });
      await expect(results(page)).toHaveCount(10);
    });

    it('keeps the size of a page for another tab and another query', async ({ page }) => {
      await page.goto('/search?q=batavia&size=25');
      await expect(results(page)).toHaveCount(25);

      await resultTab(page, 'Persons').click();
      await expect(results(page)).toHaveCount(25);
      await expectUrlParams(page, { size: '25', tab: 'persons' });
    });

    it('ends at the last page', async ({ page }) => {
      await page.goto('/search?q=batavia&tab=ships&size=50&page=2');
      await expectResultsLoaded(page);

      const [, last, total] = /^51–(\d+) of (\d+) ships$/.exec(await resultRange(page).innerText()) ?? [];
      expect(last).toBe(total);
      await expect(results(page)).toHaveCount(Number(total) - 50);
      await expect(resultPages(page).getByRole('button', { name: /Next/ })).toBeDisabled();
    });

    it('has no pages to go to for results that fit on one, and still the choice of how many', async ({ page }) => {
      await page.goto('/search?q=person:"Hendrick Swaardecroon"&tab=persons');

      await expect(resultRange(page)).toHaveText('1 of 1 persons');
      await expect(resultPages(page)).toHaveCount(0);
      await expect(pageSize(page, 25)).toBeVisible();
    });

    it('says so for a page beyond the last, and offers the first', async ({ page }) => {
      await page.goto('/search?q=batavia&tab=ships&page=99');

      await expect(page.getByTestId('no-such-page')).toContainText('There is no page 99 of these results.');

      await page.getByRole('button', { name: 'Go to the first page' }).click();

      await expect(results(page)).toHaveCount(10);
      await expectUrlParams(page, { page: null });
    });

    it('goes from a page beyond the last to the last page with "Previous"', async ({ page }) => {
      await page.goto('/search?q=batavia&tab=ships&size=50&page=99');
      await expect(page.getByTestId('no-such-page')).toBeVisible();

      await resultPages(page).getByRole('button', { name: /Previous/ }).click();

      await expectUrlParams(page, { page: '2' });
      await expect(resultRange(page)).toHaveText(/^51–\d+ of \d+ ships$/);
    });

    it('asks once for the results of another tab: its first page, not also the page that was open', async ({ page }) => {
      await page.goto('/search?q=batavia&page=5');
      await expect(resultRange(page)).toHaveText(/^41–50 of /);
      let searches = 0;
      page.on('request', (request) => {
        searches += isSearchOfTab(request.url(), request.postData(), 'ships') ? 1 : 0;
      });

      await resultTab(page, 'Ships').click();
      await expect(resultRange(page)).toHaveText(/^1–10 of \d+ ships$/);
      await expectResultsLoaded(page);

      expect(searches).toBe(1);
    });

    it('says how far a search with more than 10,000 results can be paged through', async ({ page }) => {
      await page.goto('/search?q=batavia');

      await expect(page.getByTestId('result-window')).toContainText('the first 10,000 can be paged through');
      await expect(resultPages(page)).toContainText('of 1000');

      await page.goto('/search?q=batavia&page=1000');
      await expect(resultRange(page)).toHaveText(/^9,991–10,000 of /);
      await expect(resultPages(page).getByRole('button', { name: /Next/ })).toBeDisabled();

      await page.goto('/search?q=batavia&page=1001');
      await expect(page.getByTestId('no-such-page')).toBeVisible();
    });

    it('starts at the first page again for a new query and for another tab', async ({ page }) => {
      await page.goto('/search?q=batavia&page=4');
      await expect(resultRange(page)).toHaveText(/^31–40 of /);

      await resultTab(page, 'Persons').click();
      await expectUrlParams(page, { page: null, tab: 'persons' });
      await expect(resultRange(page)).toHaveText(/^1–10 of /);
    });

    it('tells when another page cannot be loaded, and loads it with "Try again"', async ({ page }) => {
      const message = page.getByRole('alert').filter({ hasText: 'This search could not be run.' });
      await page.goto('/search?q=paard');
      await expect(results(page)).toHaveCount(10);

      await page.route(searchRequests, (route) => route.abort());
      await resultPages(page).getByRole('button', { name: /Next/ }).click();
      await expect(message).toBeVisible({ timeout: 20_000 });

      await page.unroute(searchRequests);
      await message.getByRole('button', { name: 'Try again' }).click();

      await expect(resultRange(page)).toHaveText(/^11–20 of /);
    });
  });

  describe('order', () => {
    it('is by relevance at first, which the url does not say', async ({ page }) => {
      await page.goto('/search?q=batavia');

      await expect(resultOrder(page, 'Relevance')).toBeChecked();
      await expectUrlParams(page, { sort: null });
    });

    // Lodewijk, 8 December: smaller buttons. The oldest and the newest first are one, with an
    // arrow of the icons of the design package; the inventory number is "Inv. no."
    it('has one button for the date, which turns the order when it is pressed again, and says so', async ({ page }) => {
      await page.goto('/search?q=paard');
      await expect(results(page)).toHaveCount(10);
      const group = page.getByRole('radiogroup', { name: 'Order of the results' });
      const date = page.getByTestId('sort-by-date');
      const arrow = date.locator('svg');

      await expect(group.getByRole('radio')).toHaveText(['Relevance', 'Date', 'Inv. no.']);
      await expect(group.getByRole('radio', { name: 'Inventory number, lowest first', exact: true })).toHaveText('Inv. no.');
      // The arrow is an icon, before the word, as the icons of the buttons of the viewer
      await expect(arrow).toBeVisible();
      expect((await arrow.boundingBox())!.width).toBe(16);
      expect((await arrow.boundingBox())!.x).toBeLessThan((await date.getByText('Date').boundingBox())!.x);

      await date.click();
      await expectUrlParams(page, { sort: 'oldest' });
      await expect(date).toHaveAccessibleName('Date, oldest first');
      await expect(date).toBeChecked();
      await expect(arrow).toHaveCSS('rotate', 'none');
      await page.mouse.move(0, 0);
      await date.hover();
      await expect(tooltip(page)).toHaveText('Date, oldest first. Press again for newest first.');

      await date.click();
      await expectUrlParams(page, { sort: 'newest' });
      await expect(date).toHaveAccessibleName('Date, newest first');
      await expect(date).toBeChecked();
      await expect(arrow).toHaveCSS('rotate', '180deg');

      await date.click();
      await expectUrlParams(page, { sort: 'oldest' });

      // From another order the date starts with the oldest again
      await orderBy(page, 'Inventory number');
      await expect(date).not.toBeChecked();
      await date.click();
      await expectUrlParams(page, { sort: 'oldest' });
    });

    it('shows the oldest documents first, or the newest', async ({ page }) => {
      await page.goto('/search?q=paard');
      await expect(results(page)).toHaveCount(10);

      await orderBy(page, 'Oldest first');
      await expectUrlParams(page, { q: 'paard', sort: 'oldest' });
      await expectResultsLoaded(page);
      const oldest = await shownYears(page, 'first');
      expect(oldest).toEqual([...oldest].sort((a, b) => a - b));

      await orderBy(page, 'Newest first');
      await expectUrlParams(page, { sort: 'newest' });
      await expectResultsLoaded(page);
      const newest = await shownYears(page, 'last');
      expect(newest).toEqual([...newest].sort((a, b) => b - a));
      expect(newest[0]).toBeGreaterThan(oldest[0]);
    });

    // The order is that of the dates of the index, which is all that Elasticsearch can sort by. The
    // years that a ship shows are read from its records and can be others (DECISIONS.md, decision
    // 215), so here the list is looked at with the years of the index
    it('shows the ships in the order of their years in the index, with the ships without years last', async ({ page }) => {
      await page.route('**/_serverFn/**', (route) => (isServerFunction(route.request().url(), 'activeYears') ? route.abort() : route.continue()));
      await page.goto('/search?q=batavia&tab=ships&sort=oldest&size=50');
      await expectResultsLoaded(page);
      await expect(resultOrder(page, 'Oldest first')).toBeChecked();

      const dates = await resultDates(page).allInnerTexts();
      const dated = dates.filter(Boolean);
      expect(dated.length).toBeGreaterThan(2);
      // Every ship with years comes before the first without
      expect(dates.slice(0, dated.length)).toEqual(dated);
      const firstYears = await shownYears(page, 'first');
      expect(firstYears).toEqual([...firstYears].sort((a, b) => a - b));
    });

    it('starts at the first page again in another order, and keeps the order on the next page', async ({ page }) => {
      await page.goto('/search?q=batavia&tab=persons&page=3');
      await expect(resultRange(page)).toHaveText(/^21–30 of /);

      await orderBy(page, 'Newest first');
      await expectUrlParams(page, { sort: 'newest', page: null });

      await resultPages(page).getByRole('button', { name: /Next/ }).click();
      await expectUrlParams(page, { sort: 'newest', page: '2' });
      await expect(resultOrder(page, 'Newest first')).toBeChecked();
    });

    it('has no order to pick on the tabs whose results have no dates', async ({ page }) => {
      for (const tab of ['places', 'concepts']) {
        await page.goto(`/search?q=batavia&tab=${tab}&sort=oldest`);
        await expectResultsLoaded(page);

        await expect(page.getByRole('radiogroup', { name: 'Order of the results' }), tab).toHaveCount(0);
        await expect(results(page).first(), tab).toBeVisible();
      }
    });

    it('keeps the order when a filter is removed', async ({ page }) => {
      await page.goto('/search?q=batavia&sort=oldest&date=1700:1750');
      await expect(resultOrder(page, 'Oldest first')).toBeChecked();

      await page.getByRole('button', { name: 'Clear 1 filter' }).click();

      await expectUrlParams(page, { q: 'batavia', date: null, sort: 'oldest' });
      await expect(resultOrder(page, 'Oldest first')).toBeChecked();
    });

    it('sorts a person with only a first year by that year, and finds that person by the year', async ({ page }) => {
      // Person_2545 has a first date in 1620 and no last date
      await page.goto('/search?q=person:"Gon Thay" year:1620&tab=persons&sort=newest');

      const person = results(page).filter({ has: page.getByRole('heading', { name: 'Gon Thay', exact: true }) }).first();
      await expect(person.getByTestId('result-date')).toHaveText('1620');
    });

    it('shows the documents by inventory number: in the order of the archive', async ({ page }) => {
      await page.goto('/search?q=batavia');

      await orderBy(page, 'Inventory number');
      await expectUrlParams(page, { q: 'batavia', sort: 'inventory' });
      await expectResultsLoaded(page);

      // The last level of the place in the archive starts with the inventory number
      const volumes = await page.locator('[data-test="archive-level"]:last-child').allTextContents();
      const numbers = volumes.map((volume) => Number(/^(\d+)[A-Z]? /.exec(volume)?.[1]));
      expect(numbers).toHaveLength(10);
      expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
      // As numbers: the lowest of the archive of the VOC has four digits, the highest five
      expect(numbers[0]).toBeLessThan(2000);
    });

    // Lodewijk, 8 December: an arrow for the inventory number too
    it('turns the order by inventory number when its button is pressed again: the last volume of the archive first', async ({ page }) => {
      await page.goto('/search?q=batavia');
      await expect(results(page)).toHaveCount(10);
      const inventory = page.getByTestId('sort-by-inventory');
      const arrow = inventory.locator('svg');
      // The last level of the place in the archive starts with the inventory number
      const numbers = async () => (await page.locator('[data-test="archive-level"]:last-child').allTextContents())
        .map((volume) => Number(/^(\d+)[A-Z]* /.exec(volume)?.[1]));

      await page.mouse.move(0, 0);
      await inventory.hover();
      await expect(tooltip(page)).toHaveText('By inventory number, lowest first: the order of the archive');
      await inventory.click();
      await expectUrlParams(page, { sort: 'inventory' });
      await expect(inventory).toHaveAccessibleName('Inventory number, lowest first');
      await expect(arrow).toHaveCSS('rotate', 'none');
      await expectResultsLoaded(page);
      const lowest = await numbers();

      await inventory.click();
      await expectUrlParams(page, { sort: 'inventory-desc' });
      await expect(inventory).toHaveAccessibleName('Inventory number, highest first');
      await expect(inventory).toBeChecked();
      await expect(arrow).toHaveCSS('rotate', '180deg');
      await expectResultsLoaded(page);
      await expect.poll(async () => (await numbers())[0]).toBeGreaterThan(lowest[0]);
      const highest = await numbers();
      expect(highest).toHaveLength(10);
      expect(highest).toEqual([...highest].sort((a, b) => b - a));
      // As numbers: the highest of the archive of the VOC has five digits
      expect(highest[0]).toBeGreaterThan(10000);

      await inventory.click();
      await expectUrlParams(page, { sort: 'inventory' });
    });

    // A volume with a letter comes right after the number it has: 1171A, 1171B, 1172
    it('has a volume with a letter after its number, and before the next number', async ({ page }) => {
      await page.goto('/search?q=inventory:(1170 OR 1171A OR 1171B OR 1172)&sort=inventory&size=50');
      await expectResultsLoaded(page);
      const volumes = async () => (await page.locator('[data-test="archive-level"]:last-child').allTextContents()).map((volume) => volume.split(' ')[0]);

      const lowestFirst = await volumes();
      expect([...new Set(lowestFirst)]).toEqual(['1170', '1171A', '1171B', '1172'].filter((volume) => lowestFirst.includes(volume)));
      expect(lowestFirst[0]).toBe('1170');

      await orderBy(page, 'Inventory number, highest first');
      await expectResultsLoaded(page);
      await expect.poll(async () => (await volumes())[0]).toBe('1172');
      const highestFirst = await volumes();
      expect([...new Set(highestFirst)]).toEqual(['1172', '1171B', '1171A', '1170'].filter((volume) => highestFirst.includes(volume)));
    });

    it('has the order by inventory number for the documents only', async ({ page }) => {
      await page.goto('/search?q=batavia&tab=ships&sort=inventory');
      await expectResultsLoaded(page);

      await expect(resultOrder(page, 'Inventory number')).toHaveCount(0);
      await expect(page.getByTestId('sort-by-inventory')).toHaveCount(0);
      await expect(resultOrder(page, 'Relevance')).toBeChecked();
    });

    it('goes back to relevance', async ({ page }) => {
      await page.goto('/search?q=batavia&tab=ships&sort=newest');
      await expect(resultOrder(page, 'Newest first')).toBeChecked();

      await orderBy(page, 'Relevance');

      await expectUrlParams(page, { sort: null });
      await expect(resultOrder(page, 'Relevance')).toBeChecked();
    });
  });

  describe('on a phone', () => {
    it.use({ viewport: { width: 390, height: 760 } });

    it('fits the rows, the order and the pages in the width of the screen', async ({ page }) => {
      await page.goto('/search?q=batavia&tab=persons&page=3');
      await expectResultsLoaded(page);

      await pageSize(page, 50).scrollIntoViewIfNeeded();
      await expect(resultPages(page).getByRole('button', { name: /Next/ })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    });

    it('shows three snippets of a document at most, as on a wide screen', async ({ page }) => {
      await page.goto('/search?q=batavia');
      await expect(results(page)).toHaveCount(10);
      await expect(page.getByTestId('more-snippets').first()).toBeVisible();

      const perDocument = await results(page).evaluateAll((rows) => rows.map((row) => row.querySelectorAll('[data-test="snippet"]').length));
      expect(Math.max(...perDocument)).toBe(3);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    });

    it('shows of the place of a document in the archive the volume only, and names all of it', async ({ page }) => {
      await page.goto('/search?q=batavia');
      const archive = results(page).first().getByTestId('result-archive');
      const levels = archive.getByTestId('archive-level');
      await expect(archive).toBeVisible();

      const [line, archiveLevel, volume] = await Promise.all([archive, levels.first(), levels.last()].map((part) => part.boundingBox()));
      expect(archiveLevel!.width).toBeLessThanOrEqual(1);
      // The volume starts the line: no sign before it
      expect(volume!.x - line!.x).toBeLessThan(1);
      await expect(archive.getByText('…', { exact: true })).toBeHidden();
      await expect(archive).toHaveAccessibleName(/^Place in the archive: NL-HaNA 1\.04\.02 › Deel I.* › \d+[A-Z]? /);
    });
  });

  describe('on a wide screen', () => {
    it.use({ viewport: { width: 1920, height: 1000 } });

    it('is no wider than a result can be read, with its snippets inside it', async ({ page }) => {
      await page.setViewportSize({ width: 2560, height: 1000 });
      await page.goto('/search?q=batavia');
      await expect(results(page)).toHaveCount(10);

      const row = (await results(page).first().boundingBox())!;
      const snippet = (await page.getByTestId('snippet').first().boundingBox())!;
      // `--results-width` of Search.module.css
      expect(row.width).toBe(88 * 16);
      expect(snippet.x + snippet.width).toBeLessThanOrEqual(row.x + row.width);
    });
  });
});
