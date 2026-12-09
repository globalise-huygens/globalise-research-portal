import { expect, test as it, type Locator, type Page } from '@playwright/test';
import { results, snippets } from './searchPage.ts';

const describe = it.describe;

const marks = (page: Page): Locator => snippets(page).locator('mark');

async function searchFor(page: Page, query: string, urlParams = '') {
  await page.goto(`/search?q=${encodeURIComponent(query)}${urlParams}`);
  await expect(marks(page).first()).toBeVisible();
}

// The marked words of the snippets that are on the page
async function markedWords(page: Page): Promise<string[]> {
  return marks(page).allInnerTexts();
}

// Whether a word is another with at most one letter added, left out or changed
function isOneEditFrom(word: string, other: string): boolean {
  let same = 0;
  while (same < word.length && word[same] === other[same]) {
    same++;
  }
  const [rest, otherRest] = [word.slice(same), other.slice(same)];
  return [rest === otherRest, rest.slice(1) === otherRest.slice(1), rest.slice(1) === otherRest, rest === otherRest.slice(1)].some(Boolean);
}

// Snippets, their marks and the way to the viewer (task 8)
describe('snippets', () => {
  describe('the marked words', () => {
    it('marks every word of a query', async ({ page }) => {
      await searchFor(page, 'peper nagelen');

      await expect(marks(page).filter({ hasText: /peper/i }).first()).toBeVisible();
      await expect(marks(page).filter({ hasText: /nagelen/i }).first()).toBeVisible();
    });

    it('marks the words that a wildcard finds', async ({ page }) => {
      await searchFor(page, 'slav*');

      for (const word of await markedWords(page)) {
        expect(word).toMatch(/^slav/i);
      }
    });

    it('marks the words that a fuzzy term finds', async ({ page }) => {
      await searchFor(page, 'timmerman~1');

      for (const word of await markedWords(page)) {
        expect(isOneEditFrom(word.toLowerCase(), 'timmerman'), word).toBe(true);
      }
    });

    it('marks the words of a pill, inside their annotation', async ({ page }) => {
      await searchFor(page, 'person:"Hendrick Swaardecroon"');

      for (const word of await markedWords(page)) {
        expect(word).toMatch(/hendrick|swaardecroon/i);
      }
    });

    it('marks the mentions of "any …"', async ({ page }) => {
      await searchFor(page, 'place:* year:1700');

      await expect(results(page)).toHaveCount(10);
      await expect(marks(page).first()).toBeVisible();
    });

    it('marks both sides of a proximity search', async ({ page }) => {
      await searchFor(page, '(place:Batavia event:Payment)~5');
      const first = results(page).first();

      await expect(first.getByTestId('snippet')).toHaveCount(3);
      // Batavia, and next to it the word of a payment
      await expect(first.locator('mark').filter({ hasText: /^batavia$/i }).first()).toBeVisible();
      await expect(first.locator('mark').filter({ hasNotText: /batavia/i }).first()).toBeVisible();
    });

    it('marks the spelling variants of a word', async ({ page }) => {
      await searchFor(page, 'paard');

      await expect(marks(page).filter({ hasText: /^p(?!aard$)\w+$/i }).first()).toBeVisible();
    });
  });

  describe('how a snippet looks', () => {
    it('marks what the search found in the colour of the hit that the viewer is on', async ({ page }) => {
      await searchFor(page, 'peper');
      const hitColour = await page.evaluate(() => {
        const probe = document.body.appendChild(document.createElement('span'));
        probe.style.color = 'var(--search-hit-active)';
        const colour = getComputedStyle(probe).color;
        probe.remove();
        return colour;
      });

      expect(hitColour).toBe('rgb(255, 150, 50)');
      expect(await marks(page).first().evaluate((mark) => getComputedStyle(mark).backgroundColor)).toBe(hitColour);
    });

    it('shows the text of a snippet without colours for its annotations', async ({ page }) => {
      await searchFor(page, '(place:Batavia event:Payment)~5');

      await expect(snippets(page).first()).toBeVisible();
      await expect(snippets(page).locator('[data-presentation-family]')).toHaveCount(0);
    });

    it('keeps the hit terms of the index out of the page', async ({ page }) => {
      await searchFor(page, 'profession:koopman');

      await expect(results(page)).toHaveCount(10);
      expect(await page.content()).not.toContain('_hit_term');
    });

    it('says on which scan every snippet is', async ({ page }) => {
      await searchFor(page, '(place:Batavia event:Payment)~5');
      const first = results(page).first();

      await expect(first.getByTestId('snippet')).toHaveCount(3);
      await expect(first.getByTestId('snippet-scan')).toHaveCount(3);
    });
  });

  // Every kind of query of the query language (TASKS.md, the table of task 2). A query that only
  // filters the documents, as `title:` and `year:` do, has a word next to it: it has no snippets
  const queries = [
    'peper',
    '"prins eugenius"',
    'peper nagelen',
    'peper OR nagelen',
    'peper NOT nagelen',
    '(peper OR nagelen) AND Banda',
    'slav*',
    '*javaans*',
    'j?cob',
    'timmerman~1',
    '"slaven Batavia"~5',
    'person:adriaan',
    'person:"Hendrick Swaardecroon"',
    'title:missive peper',
    'ship:*',
    'event:Payment',
    'event:"Movement & transport"',
    'peper year:1680',
    'peper year:1680-1690',
    '(place:Batavia event:Payment)~5',
    '(slaa* OR slav* place:*javaans*)~5',
    'batavia NOT IN place:*',
    'batavia NOT IN place',
    'occupation:koopman',
    'ethnicity:chinese',
  ];

  describe('from a snippet to the viewer', () => {
    // The viewer does not always scroll the text to the hit (DECISIONS.md, decision 10)
    describe.configure({ retries: 2 });

    for (const query of queries) {
      it(`opens the scan of a snippet with its hit highlighted: ${query}`, async ({ page }) => {
        await searchFor(page, query, byRelevance.has(query) ? '' : newestFirst);

        const { scan, word } = await openFirstSnippet(page);

        await expect(page).toHaveURL(new RegExp(`/inventory:\\w+/0*${scan}$`));
        await expect(activeHit(page).first()).toBeInViewport();
        expect(await highlightedText(page)).toBe(withoutSpaces(word));
      });
    }

    it('shows a passage that the index has twice once, on its scan, where the offset database counts per scan', async ({ page }) => {
      // NL-HaNA_1.04.02_2035_0275-0276: the index has its list of gifts twice, and the offset
      // database counts each of its two scans from 0 (DECISIONS.md, decision 173)
      await searchFor(page, 'Spanpaarden title:"Translaet Malijse missive"');
      const first = results(page).first();

      await expect(first.getByTestId('snippet')).toHaveCount(1);
      await expect(first.getByTestId('snippet-scan')).toHaveText('Scan 276');
      await first.getByTestId('snippet').click();

      await expect(page).toHaveURL(/\/inventory:2035\/0276$/);
      await expect(activeHit(page).first()).toBeInViewport();
      expect(await highlightedText(page)).toBe('Spanpaarden');
    });
  });

  describe('the translation', () => {
    it('lists the snippets of the translation first, each with its text and its scan, and opens the viewer on that scan with the translation', async ({ page }) => {
      await searchFor(page, 'translation:(pepper) nagelen');
      const first = results(page).first();
      const labels = first.getByTestId('snippet-scan');

      // Both texts match: every snippet says which text it is from
      await expect(labels.first()).toHaveText(/^English translation · scan \d+$/);
      await expect(page.getByTestId('snippet-scan').filter({ hasText: /^Original · scan \d+$/ }).first()).toBeVisible();
      const snippet = first.getByTestId('snippet').first();
      await expect(snippet.locator('mark').first()).toHaveText(/^pepper$/i);
      const scan = /\d+$/.exec((await labels.first().innerText()))![0];

      await snippet.click();

      await expect(page).toHaveURL(new RegExp(`/inventory:\\w+/0*${scan}$`));
      await expect(page.getByTestId('translation-view')).toContainText(/pepper/i);
      await expect(page.getByRole('alert')).toHaveCount(0);
    });

    // A scan of a document with a translation
    const scan = '/hdl:20.500.14722/inventory:3025/0269';

    it('opens the viewer on a scan with its English translation, as a snippet of the translation does', async ({ page }) => {
      await page.goto(`${scan}?view=translation&q=${encodeURIComponent('translation:(pepper)')}`);

      await expect(page.getByTestId('translation-view')).toContainText('12 October 1759');
      await expect(currentScan(page)).toHaveText(/269/);
      await expect(page).toHaveURL(new RegExp(`${scan}$`));
    });

    it('opens the viewer with the text it showed last, without a text in the link', async ({ page }) => {
      await page.goto(scan);

      await expect(currentScan(page)).toHaveText(/269/);
      await expect(page.getByTestId('translation-view')).toHaveCount(0);
    });

    it('opens the translation on a phone that showed the scan last', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.addInitScript(() => {
        const mobile = { selectedView: 'viewer', selectedManifestView: 'scan' };
        const state = { transcriptionMode: 'line-by-line', transcriptionScale: 100, responsive: { desktop: { paneRatio: 0.5 }, mobile } };
        localStorage.setItem('settings', JSON.stringify({ state, version: 0 }));
      });

      await page.goto(`${scan}?view=translation`);

      await expect(page.getByTestId('translation-view')).toContainText('12 October 1759');
    });

    it('leaves the translation for the text, for a snippet of the text: the translation has no highlights', async ({ page }) => {
      await page.goto(`${scan}?view=translation`);
      await expect(page.getByTestId('translation-view')).toBeVisible();

      await searchFor(page, 'aangereekent', '&date=1750:1770');
      await snippets(page).filter({ has: page.getByTestId('snippet-scan') }).first().click();

      await expect(activeHit(page).first()).toBeInViewport();
      await expect(page.getByTestId('translation-view')).toHaveCount(0);
    });
  });

  describe('the viewer with a search that it can not show', () => {
    const document = '/hdl:20.500.14722/inventory:3025/0259-0892';
    const open = (page: Page, urlParams: Record<string, string>) => page.goto(`${document}?${new URLSearchParams(urlParams).toString()}`);

    // Queries that the search bar holds back, or that find nothing in this document
    for (const q of ['(a NOT b)~5', '"unclosed', 'translation:(pepper)', 'foo:bar', 'place:* NOT IN place:*', 'qqqzzzxxy', ')(']) {
      it(`shows the document with a message, and no error page: ${q}`, async ({ page }) => {
        await open(page, { q, snippet: 'Batavia' });

        await expect(currentScan(page)).toHaveText(/259/);
        // A query that fails also gets the toast of its error (upstream #357; decision 323)
        await expect(page.getByRole('alert').filter({ hasText: 'Search result could not be located' })).toBeVisible();
        await expect(page.locator('.fallback-page')).toHaveCount(0);
      });
    }

    it('shows the document for a snippet that is not in it', async ({ page }) => {
      await open(page, { q: 'Batavia', snippet: 'a text that this document does not have' });

      await expect(page.getByRole('alert')).toContainText('Search result could not be located: showing first hit');
      await expect(activeHit(page).first()).toBeVisible();
      await expect(page.locator('.fallback-page')).toHaveCount(0);
    });

    it('highlights the hit with everything else that the url of the search can have', async ({ page }) => {
      await searchFor(page, 'aangereekent', '&tab=documents&persons.occupation=x&ships.colour=red&page=1&size=10&sort=newest&date=1750:1770');
      const snippet = snippets(page).filter({ has: page.getByTestId('snippet-scan') }).first();
      await expect(snippet).toBeVisible();

      await snippet.click();

      await expect(activeHit(page).first()).toBeInViewport();
      await expect(page.locator('.fallback-page')).toHaveCount(0);
    });
  });
});

// The scan that the viewer is on, in the row of scans
function currentScan(page: Page): Locator {
  return page.getByTestId('facsimile-labels').locator('[data-test="scan-label"][aria-current="true"]');
}

const withoutSpaces = (text: string) => text.replace(/\s/g, '');

// The highlight of the hit that the viewer opened at, in the text next to the scan
function activeHit(page: Page): Locator {
  return page.locator('span.active-hit');
}

// The highlighted text of that hit: a hit is in as many parts as it has annotations and lines
async function highlightedText(page: Page): Promise<string> {
  return withoutSpaces((await activeHit(page).allInnerTexts()).join(''));
}

// The offset database counts the text of the documents of these inventory numbers per scan. The
// app places their scans after each other, which is right for most and not for all of them
// (DECISIONS.md, decisions 146, 157 and 173), so these tests take another document
function hasRightOffsets(href: string): boolean {
  const inventory = Number(/inventory:(\d+)/.exec(href)?.[1]);
  return inventory < 1584 || inventory > 2041;
}

// The first results by relevance are often of those inventory numbers, which are of 1697 to 1726
const newestFirst = '&sort=newest';

// But for these: `NOT IN` finds the documents of an earlier run of the index, which write their
// annotations in another way, and those are its newest. The offset database does not have them
// (DECISIONS.md, decision 145)
const byRelevance = new Set(['batavia NOT IN place:*', 'batavia NOT IN place']);

/**
 * Opens the first snippet that says on which scan it is, of a document that the offset database
 * has right.
 *
 * @returns the number of that scan, and the first marked word of the snippet
 */
async function openFirstSnippet(page: Page): Promise<{ scan: string; word: string }> {
  const located = snippets(page).filter({ has: page.getByTestId('snippet-scan') });
  await expect(located.first()).toBeVisible();
  // The snippets of each document come when they are there: the first ones can be of a document
  // that the offset database has wrong
  const findWithRightOffsets = async () => (await located.evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? '')))
    .find(hasRightOffsets);
  await expect.poll(findWithRightOffsets, 'a snippet of a document that the offset database has right').toBeDefined();
  // By its link: where it is in the list changes while the snippets of other documents come
  const href = (await findWithRightOffsets())!;
  const snippet = located.and(page.locator(`[href="${href.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"]`)).first();
  const scan = (await snippet.getByTestId('snippet-scan').innerText()).replace('Scan ', '');
  const word = await snippet.locator('mark').first().innerText();

  await snippet.click();

  await expect(page).toHaveURL(/\/inventory:/);
  return { scan, word };
}
