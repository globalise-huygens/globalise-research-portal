import { expect, test as it, type Locator, type Page } from '@playwright/test';
import {
  expectResultsLoaded, expectTabsCounted, facet, facetValue, facetValues, resultRange, results, resultTab, resultTitles, searchField,
  selectedFilters, snippets, suggestionList, tabLabels, tick,
} from './searchPage.ts';

const describe = it.describe;

const width = 390;

// Nothing is wider than the screen: the page does not scroll sideways
async function expectFitsScreen(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
}

// The number of results of the open tab, from "1–10 of 92 ships"
async function resultCount(page: Page): Promise<number> {
  await expectResultsLoaded(page);
  const total = /of ([\d,]+)/.exec(await resultRange(page).innerText())?.[1] ?? '0';
  return Number(total.replaceAll(',', ''));
}

/**
 * The search on a phone, from the bar to the viewer, by touch (task 12): the search, the tabs,
 * the filters as a panel behind their button, and the results. Each part has its own tests on
 * this width in the file of that part; this one is the way through all of them.
 */
describe('on a phone', () => {
  it.use({ viewport: { width, height: 844 }, hasTouch: true });

  it('searches, opens a tab, filters in the panel of the filters, and opens a document, without scrolling sideways', async ({ page }) => {
    // The search: the bar with its suggestions
    await page.goto('/search');
    await searchField(page).tap();
    await page.keyboard.type('batavia');
    await expect(suggestionList(page)).toBeVisible();
    const list = (await suggestionList(page).boundingBox())!;
    expect(list.x).toBeGreaterThanOrEqual(0);
    expect(list.x + list.width).toBeLessThanOrEqual(width);
    await page.keyboard.press('Enter');

    await expect(results(page)).toHaveCount(10);
    await expect(snippets(page).first()).toBeVisible();
    await expectFitsScreen(page);

    // The tabs: each with its icon and its count on the screen (its name is for a screen reader)
    await expectTabsCounted(page);
    for (const label of tabLabels) {
      const tab = (await resultTab(page, label).boundingBox())!;
      expect(tab.x, label).toBeGreaterThanOrEqual(0);
      expect(tab.x + tab.width, label).toBeLessThanOrEqual(width);
    }
    await resultTab(page, 'Ships').tap();
    await expect(resultTab(page, 'Ships')).toHaveAttribute('aria-selected', 'true');
    await expect(resultTitles(page).first()).toContainText(/batavia/i);
    const ships = await resultCount(page);
    await expectFitsScreen(page);

    // The filters: a panel behind their button, over the page
    await expect(page.getByTestId('facet')).toHaveCount(0);
    await page.getByRole('button', { name: 'Open filters' }).tap();
    const filters = page.getByRole('dialog');
    await expect(filters.getByRole('heading', { name: /^Filter / })).toBeVisible();
    await tick(filters.locator('[data-test="facet"][data-facet="Place"]').getByRole('row', { name: 'Jakarta' }));
    await filters.getByRole('button', { name: 'Close filters' }).tap();
    await expect(filters).toHaveCount(0);

    // The results: fewer of them, and the filter as a chip that takes it away
    await expect(selectedFilters(page)).toContainText('Place: Jakarta');
    await expect.poll(() => resultCount(page)).toBeLessThan(ships);
    await expectFitsScreen(page);
    await selectedFilters(page).getByRole('button', { name: 'Remove the filter Place: Jakarta' }).tap();
    await expect(selectedFilters(page)).toHaveCount(0);
    await expect.poll(() => resultCount(page)).toBe(ships);

    // A document: from its snippet to the viewer
    await resultTab(page, 'Documents').tap();
    await expect(snippets(page).first()).toBeVisible();
    await snippets(page).first().tap();
    await expect(page).toHaveURL(/\/hdl:20\.500\.14722\/inventory:\d+\/.*q=batavia/);
    await expectFitsScreen(page);
  });

  // Lodewijk, 5 December: the globe could not be zoomed on a phone (DECISIONS.md, decision 235)
  it('zooms the globe of the filters with two fingers, and turns it with the one that stays', async ({ page }) => {
    await page.goto('/search?tab=ships&q=batavia');
    await page.getByRole('button', { name: 'Open filters' }).tap();
    const canvas = page.getByRole('dialog').getByTestId('results-globe').locator('canvas');
    await canvas.scrollIntoViewIfNeeded();
    // Until the globe has turned to its places
    await page.waitForTimeout(2500);
    const box = (await canvas.boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];

    // Touches with two fingers are sent through the browser itself: the page has one finger
    const browser = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', fingers: [number, number][]) => browser
      .send('Input.dispatchTouchEvent', { type, touchPoints: fingers.map(([left, top], id) => ({ x: left, y: top, id })) });
    const pinch = async (from: number, to: number) => {
      await touch('touchStart', [[x - from, y]]);
      await touch('touchStart', [[x - from, y], [x + from, y]]);
      const step = from < to ? 10 : -10;
      for (let apart = from; apart !== to; apart += step) {
        await touch('touchMove', [[x - apart - step, y], [x + apart + step, y]]);
      }
    };
    // How much of the canvas the globe covers, in percent, and what it shows: the picture itself
    const drawn = () => canvas.evaluate((element: HTMLCanvasElement) => {
      const { data } = element.getContext('2d')!.getImageData(0, 0, element.width, element.height);
      let covered = 0;
      for (let at = 3; at < data.length; at += 4) {
        covered += data[at] > 0 ? 1 : 0;
      }
      return { covered: Math.round(100 * covered / (element.width * element.height)), picture: element.toDataURL() };
    });
    // A whole globe is a circle in a square: 79% of it
    expect((await drawn()).covered).toBeLessThan(85);

    // Apart: the globe is larger than its canvas
    await pinch(20, 100);
    await expect.poll(async () => (await drawn()).covered).toBe(100);

    // One finger is lifted: the globe stays as it is, and turns with the finger that is left
    await touch('touchEnd', [[x - 100, y]]);
    await page.waitForTimeout(300);
    const zoomed = await drawn();
    await touch('touchMove', [[x - 100, y]]);
    expect((await drawn()).picture).toBe(zoomed.picture);
    await touch('touchMove', [[x - 40, y]]);
    await touch('touchEnd', []);
    await expect.poll(async () => (await drawn()).picture).not.toBe(zoomed.picture);
    expect((await drawn()).covered).toBe(100);

    // Together, from the sides of the globe, further than it goes: the whole globe again, and no smaller
    await pinch(Math.floor(box.width / 20) * 10 - 10, 10);
    await touch('touchEnd', []);
    await expect.poll(async () => (await drawn()).covered).toBeLessThan(85);
    expect((await drawn()).covered).toBeGreaterThan(70);

    // A finger on the page next to the globe is no part of a gesture on it: the globe turns
    // with the finger that is on it, and is no larger
    const besideGlobe = box.y > 60 ? box.y - 40 : box.y + box.height + 40;
    const whole = await drawn();
    await touch('touchStart', [[x, y]]);
    await touch('touchStart', [[x, y], [x, besideGlobe]]);
    await touch('touchMove', [[x + 30, y], [x, besideGlobe]]);
    await touch('touchEnd', []);
    await expect.poll(async () => (await drawn()).picture).not.toBe(whole.picture);
    expect((await drawn()).covered).toBeLessThan(85);
  });
});

/**
 * The panel of the filters by touch (Lodewijk, 6 and 7 December; DECISIONS.md 254 and 255), on a
 * phone whose browser leaves 664 px of its screen to the page.
 */
describe('the filters on a phone', () => {
  it.use({ viewport: { width, height: 664 }, hasTouch: true });

  const top = async (locator: Locator) => (await locator.boundingBox())!.y;
  const centre = async (locator: Locator) => {
    const box = (await locator.boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };

  async function openFilters(page: Page, path: string): Promise<Locator> {
    await page.goto(path);
    await expectTabsCounted(page);
    await page.getByRole('button', { name: 'Open filters' }).tap();
    const filters = page.getByRole('dialog');
    await expect(filters.getByRole('heading', { name: /^Filter / })).toBeVisible();
    // The panel slides in from the left: until it is there, what is in it is not where it will be
    await expect.poll(async () => Math.round((await filters.boundingBox())!.x)).toBe(0);
    await expect(page.locator('[data-entering]')).toHaveCount(0);
    return filters;
  }

  // A finger that goes down, moves and goes up: sent through the browser itself, which the
  // page then scrolls with, or hands to what is under the finger
  async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
    const browser = await page.context().newCDPSession(page);
    const steps = 8;
    await browser.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
    for (let step = 1; step <= steps; step++) {
      const at = { x: from.x + (to.x - from.x) * step / steps, y: from.y + (to.y - from.y) * step / steps };
      await browser.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at] });
      await page.waitForTimeout(30);
    }
    await browser.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }

  // How far the list of the filters is scrolled
  const scrolled = (filters: Locator) => filters.getByTestId('facet').first().evaluate((first) => first.parentElement!.scrollTop);

  // The design colleague, 7 December: a filter scrolls in a frame of its own; no "Show more"
  it('scrolls a long filter in its own frame with a finger, and the panel with a finger next to it', async ({ page }) => {
    const filters = await openFilters(page, '/search?tab=ships');
    const list = facet(page, 'Place').getByRole('treegrid');
    await expect(facetValues(page, 'Place').first()).toBeVisible();
    await expect(filters.getByRole('button', { name: /^Show more/ })).toHaveCount(0);
    expect(await list.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeGreaterThan(200);

    // On the list: the list scrolls, the panel stays
    await list.scrollIntoViewIfNeeded();
    const panelAt = await scrolled(filters);
    const onList = await centre(list);
    await drag(page, { x: onList.x, y: onList.y + 60 }, { x: onList.x + 4, y: onList.y - 90 });
    await expect.poll(() => list.evaluate((element) => element.scrollTop)).toBeGreaterThan(50);
    expect(await scrolled(filters)).toBe(panelAt);

    // On the heading of a filter: the panel scrolls
    const heading = await centre(facet(page, 'Place').locator('> button[slot="trigger"]'));
    await drag(page, { x: heading.x, y: heading.y }, { x: heading.x + 4, y: heading.y - 200 });
    await expect.poll(() => scrolled(filters)).toBeGreaterThan(panelAt + 100);
  });

  it('scrolls on with a finger on a filter whose levels are open', async ({ page }) => {
    const filters = await openFilters(page, '/search?q=batavia');
    const rows = facetValues(page, 'Archive');
    await expect(rows).toHaveCount(2);

    // Two levels down: more rows than the screen has room for
    for (const level of ['Deel I Heren Zeventien en kamer Amsterdam', 'Deel I/E INGEKOMEN STUKKEN UIT INDIË']) {
      await facetValue(page, 'Archive', level).first().locator('button[slot="chevron"]').tap();
    }
    await expect.poll(() => rows.count()).toBeGreaterThan(4);
    expect(await scrolled(filters)).toBe(0);

    const tree = await centre(facet(page, 'Archive').getByRole('treegrid'));
    await drag(page, { x: tree.x, y: 600 }, { x: tree.x + 4, y: 250 });
    await expect.poll(() => scrolled(filters)).toBeGreaterThan(200);
  });

  it('shows what is filtered on in the panel itself, and leaves the values where they are when a chip comes', async ({ page }) => {
    const filters = await openFilters(page, '/search?q=batavia');
    const chips = filters.getByRole('region', { name: 'Selected filters' });
    const second = facetValue(page, 'Archive', 'Deel II Kamer Zeeland');
    await expect(chips).toHaveCount(0);
    const before = await top(second);

    await tick(facetValue(page, 'Archive', 'Deel I Heren Zeventien en kamer Amsterdam'));
    await expect(chips).toContainText('Archive: Deel I Heren Zeventien en kamer Amsterdam');
    await expect(chips.getByRole('button', { name: 'Clear 1 filter' })).toBeVisible();
    // The next value is still under the finger
    expect(await top(second)).toBe(before);
    // Under the filters, in the colours of the search: a link is turquoise there
    expect(await top(chips)).toBeGreaterThan(await top(second));
    await expect(chips.getByRole('button', { name: 'Clear 1 filter' })).toHaveCSS('color', 'rgb(41, 191, 204)');

    await tick(second);
    await expect(chips.getByTestId('selected-filter')).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    // The × of a chip takes the filter away, and its tick
    await chips.getByRole('button', { name: 'Remove the filter Archive: Deel II Kamer Zeeland' }).tap();
    await expect(chips.getByTestId('selected-filter')).toHaveCount(1);
    await expect(second.getByRole('checkbox')).not.toBeChecked();
  });

  it('moves an end of the date slider with a finger that is next to it, and selects the years of a bar that is tapped', async ({ page }) => {
    const filters = await openFilters(page, '/search?q=batavia');
    const date = facet(page, 'Date');
    const from = date.getByRole('textbox', { name: 'From' });
    await expect(from).toHaveValue('1600');

    // Ten pixels under the middle of the thumb, and not straight to the right
    const thumb = await centre(date.getByRole('slider', { name: 'From year' }).locator('..'));
    await drag(page, { x: thumb.x + 2, y: thumb.y + 10 }, { x: thumb.x + 80, y: thumb.y + 14 });
    await expect(from).not.toHaveValue('1600');
    await expect(filters.getByRole('region', { name: 'Selected filters' })).toContainText(/Date: 16\d\d–1824/);
    // The panel did not scroll with the finger
    expect(await scrolled(filters)).toBe(0);

    // "Add … to the search" is a line of text, without the border of a button of the browser
    await expect(date.getByTestId('add-to-search')).toHaveCSS('border-top-width', '0px');
    // In the size of the values of the other filters (Lodewijk, 8 December: it was too big)
    await expect(date.getByTestId('add-to-search')).toHaveCSS('font-size', '12px');

    // A tap on a bar selects its years: the chip and the two fields say which
    await date.locator('svg g[role="button"]').nth(4).tap();
    await expect(filters.getByRole('region', { name: 'Selected filters' })).toContainText('Date: 1700–1724');
    await expect(from).toHaveValue('1700');
    await expect(date.getByRole('textbox', { name: 'To' })).toHaveValue('1724');
  });
});
