import { expect, test as it, type Locator, type Page } from '@playwright/test';
import {
  expectResultsLoaded, expectTabsCounted, facet, facetSearch, pageSize, queryReading, resultOrder, resultRange, results, resultTab, resultTabs,
  selectedFilters, tabLabels,
} from './searchPage.ts';

const describe = it.describe;

const box = async (locator: Locator) => (await locator.boundingBox())!;
const right = async (locator: Locator) => { const { x, width } = await box(locator); return Math.round(x + width); };
const bottom = async (locator: Locator) => { const { y, height } = await box(locator); return y + height; };

async function open(page: Page, path: string) {
  await page.goto(path);
  await expectTabsCounted(page);
  await expectResultsLoaded(page);
}

// The row of tabs itself, without the room on both sides of it
const tabList = (page: Page) => resultTabs(page).getByRole('tablist');

// The panel of the filters, and the list of the filters that scrolls in it
const filters = (page: Page) => page.getByTestId('filters');
const filterList = (page: Page) => filters(page).getByTestId('facet').first().locator('..');

const scrollToEnd = (page: Page) => page.evaluate(() => {
  const scroller = document.querySelector('.site-content')!;
  scroller.scrollTop = scroller.scrollHeight;
});

// How the parts of the page line up (the feedback of the design colleague, 7 December;
// DECISIONS.md 276 to 281, and 295)
describe('search layout', () => {
  for (const width of [1920, 1440, 1100]) {
    describe(`at ${width} px`, () => {
      it.use({ viewport: { width, height: 900 } });

      it('has the search bar over the full width, then the tabs, and under the tabs the filters next to the results', async ({ page }) => {
        await open(page, '/search?q=batavia');
        const bar = await box(page.getByTestId('search-field'));
        const reading = await box(queryReading(page));
        const expansion = await box(page.getByTestId('query-expansion'));
        const tabs = await box(tabList(page));
        const panel = await box(filters(page));
        const order = await box(page.getByRole('radiogroup', { name: 'Order of the results' }));

        // The bar from one side of the page to the other
        expect(bar.x).toBeLessThanOrEqual(24);
        expect(bar.x + bar.width).toBeGreaterThanOrEqual(width - 40);
        // Under it one line about the query: how it is read at the start, its variants at the end
        expect(reading.y).toBeGreaterThanOrEqual(bar.y + bar.height);
        expect(reading.x).toBeLessThan(40);
        expect(Math.abs(await bottom(page.getByTestId('query-expansion')) - (reading.y + reading.height))).toBeLessThanOrEqual(4);
        expect(Math.abs(expansion.x + expansion.width - (bar.x + bar.width))).toBeLessThanOrEqual(2);
        expect(expansion.x).toBeGreaterThan(reading.x + reading.width);

        // The tabs under that line, in one row
        expect(tabs.y).toBeGreaterThanOrEqual(expansion.y + expansion.height);
        for (const label of tabLabels) {
          expect((await box(resultTab(page, label))).y, label).toBe((await box(resultTab(page, 'Documents'))).y);
          await expect(resultTab(page, label), label).toBeInViewport();
        }
        // The number and the order of the results end where the bar ends: on the row of the tabs
        // where that has the room, and else on a row of their own under the tabs
        expect(Math.abs(order.x + order.width - (bar.x + bar.width))).toBeLessThanOrEqual(2);
        expect((await box(resultRange(page))).x).toBeLessThan(order.x);
        if (width >= 1440) {
          expect(Math.abs(order.y - tabs.y)).toBeLessThanOrEqual(2);
          expect(order.x).toBeGreaterThan(tabs.x + tabs.width);
        } else {
          expect(order.y).toBeGreaterThanOrEqual(tabs.y + tabs.height);
        }

        // Under those: the filters against the left side, and the results next to them
        expect(panel.x).toBe(0);
        expect(panel.y).toBeGreaterThanOrEqual(order.y + order.height);
        expect((await box(results(page).first())).x).toBeGreaterThanOrEqual(panel.x + panel.width);
        // The results start at the top of their column, level with the heading of the filters
        expect((await box(results(page).first())).y - panel.y).toBeLessThan(40);
        await expect(facetSearch(page)).toHaveAttribute('placeholder', 'Search the filters');
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      });

      it('ends the page sizes where the results end', async ({ page }) => {
        await open(page, '/search?tab=ships');

        expect(await right(page.getByRole('radiogroup', { name: 'Results per page' }))).toBeCloseTo(await right(results(page).first()), -1);
      });

      it('has the grey of the filters down to the end of the page, with few results too', async ({ page }) => {
        await page.goto('/search?q=qqqxyzzy');
        await expectTabsCounted(page);

        const frame = await page.getByRole('tabpanel').evaluate((panel) => ({
          bottom: Math.round(panel.getBoundingClientRect().bottom), ground: getComputedStyle(panel).backgroundImage,
        }));
        expect(frame.bottom).toBe(900);
        expect(frame.ground).toContain('rgb(54, 54, 54)');
      });
    });
  }

  it('has the results in the middle of the room next to the filters on a large screen, and the bar over all of it', async ({ page }) => {
    await page.setViewportSize({ width: 2200, height: 900 });
    await open(page, '/search?q=batavia');
    const panel = await box(filters(page));
    const bar = await box(page.getByTestId('search-field'));
    const result = await box(results(page).first());

    // As much room between the filters and the results as right of the results
    const roomLeft = result.x - (panel.x + panel.width);
    const roomRight = 2200 - (result.x + result.width);
    expect(roomLeft).toBeGreaterThan(100);
    expect(Math.abs(roomLeft - roomRight)).toBeLessThanOrEqual(2);
    expect(bar.width).toBeGreaterThanOrEqual(2200 - 50);
    // The parchment under the results is wider than they are: it reaches from the filters to the edge of the screen
    const parchment = await box(results(page).first().locator('..'));
    expect(Math.abs(parchment.x - (panel.x + panel.width))).toBeLessThanOrEqual(1);
    expect(Math.round(parchment.x + parchment.width)).toBe(2200);
  });

  // The largest counts are those of a search for everything. A tab that is not open shows its
  // count without its name, which is there for a screen reader, one pixel wide. On the narrowest
  // phones the name of the open tab is cut short when its number is long; its number never is
  it('shows what a tab shows whole, its name and its count or its count alone, at every width between a phone and a wide screen', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, '/search');

    for (const width of [320, 360, 520, 620, 700, 800, 920, 1000, 1040, 1280, 1600]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => resultTabs(page).getByRole('tab').evaluateAll((tabs) => tabs
        // A text that is one pixel wider than its room is cut short too: "337,8…"
        .filter((tab) => [...tab.querySelectorAll(innerWidth < 390 ? '[data-test="tab-count"]' : 'span')]
          .some((text) => text.clientWidth > 1 && text.scrollWidth > text.clientWidth))
        .map((tab) => tab.textContent)), `at ${width} px`).toEqual([]);
    }
  });

  // The feedback of the design colleague, 7 December: round after all, as "Scan | Text" of the
  // viewer, which was measured: corners of 4px, the chosen button white, the others grey
  for (const width of [1920, 1100, 390]) {
    it(`has the round corners and the colours of the viewer's buttons on the tabs, the order and the page sizes at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, '/search?q=batavia');

      const groups = [
        [tabList(page), 'tab'],
        [page.getByRole('radiogroup', { name: 'Order of the results' }), 'radio'],
        [page.getByRole('radiogroup', { name: 'Results per page' }), 'radio'],
      ] as const;
      for (const [group, role] of groups) {
        await expect(group).toHaveCSS('border-radius', '4px');
        await expect(group).toHaveCSS('border-top-width', '1px');
        const chosen = group.locator('[data-selected]');
        await expect(chosen).toHaveCount(1);
        await expect(chosen).toHaveCSS('background-color', 'rgb(255, 255, 255)');
        await expect(chosen).toHaveCSS('color', 'rgb(12, 10, 9)');
        const other = group.getByRole(role).and(page.locator(':not([data-selected])')).first();
        await expect(other).toHaveCSS('color', 'rgba(255, 255, 255, 0.65)');
        // A button fills its place in the group: the corners are those of the group
        expect((await box(other)).height).toBe(32);
      }
      await expect(page.getByTestId('search-field')).toHaveCSS('border-radius', '4px');
    });
  }

  it('shows no dark bar behind a bar of the date histogram under the pointer, and names its years in the sans', async ({ page }) => {
    await open(page, '/search?tab=ships');
    const bar = facet(page, 'Date').locator('svg g[role="button"]').nth(4);

    await bar.hover();
    await expect(bar.locator('rect').first()).toHaveCSS('fill', 'none');
    await bar.focus();
    await expect(page.getByRole('tooltip')).toHaveCSS('font-family', /Noto Sans/);
  });

  it('shows no bar in the date histogram for a period without results', async ({ page }) => {
    // One document, of 1726
    await open(page, `/search?q=${encodeURIComponent('Spanpaarden title:"Translaet Malijse missive"')}`);
    const bars = facet(page, 'Date').locator('svg g[role="button"]');

    await expect(bars).not.toHaveCount(0);
    // Every period has its place under the pointer, with or without a bar
    await expect.poll(async () => (await bars.evaluateAll((periods) => periods.map((period) => period.querySelectorAll('rect').length)))
      .sort().join()).toMatch(/^(1,)+2$/);
    await bars.first().focus();
    await expect(page.getByRole('tooltip')).toContainText('0 results');
  });

  // Lodewijk, 8 December: the reading of the query and the variants were not at one height
  it('has the reading of the query and its variants on one line, their texts at one height', async ({ page }) => {
    await open(page, '/search?q=amsterdam batavia');
    const middle = (locator: Locator) => locator.evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const { top, bottom: end } = range.getClientRects()[0];
      return (top + end) / 2;
    });
    const expansion = page.getByTestId('query-expansion');
    const reading = await middle(queryReading(page));

    for (const part of [expansion.locator('label'), expansion.getByRole('status'), expansion.getByRole('button', { name: 'Show variants' })]) {
      expect(Math.abs(await middle(part) - reading)).toBeLessThanOrEqual(1.5);
    }
  });

  it('shows the chips of the selected filters under the tabs, above the results, and leaves the tabs where they are', async ({ page }) => {
    await open(page, '/search?q=batavia');
    await expect(selectedFilters(page)).toBeHidden();
    const { y } = await box(tabList(page));

    await open(page, '/search?q=batavia&date=1700:1750');
    const chip = selectedFilters(page).getByTestId('selected-filter');

    await expect(chip).toHaveText(/Date: 1700–1750/);
    expect((await box(tabList(page))).y).toBe(y);
    expect((await box(chip)).y).toBeGreaterThanOrEqual(await bottom(tabList(page)));
    expect(await bottom(chip)).toBeLessThanOrEqual((await box(results(page).first())).y);
    expect((await box(chip)).x).toBeGreaterThanOrEqual(await right(filters(page)));
    // With as much room under the chips as above them, before the parchment of the results (Lodewijk, 8 December)
    const parchment = await box(page.getByTestId('result-page').getByRole('list').first());
    expect(Math.round(parchment.y - await bottom(chip))).toBe(12);
    expect(Math.round((await box(chip)).y - await bottom(resultTabs(page)))).toBe(13);
  });

  // The search bar and the search field of the filters stay in view (DECISIONS.md 279)
  describe('scrolling', () => {
    it.use({ viewport: { width: 1440, height: 800 } });

    // Lodewijk, 8 December: the tabs and the order stay too
    it('keeps the search bar at the top, the row of the tabs under it and the filters under that, while the results scroll', async ({ page }) => {
      await open(page, '/search?tab=persons');
      await pageSize(page, 50).click();
      await expect(results(page)).toHaveCount(50);
      const header = await bottom(page.locator('.site-header'));

      await scrollToEnd(page);

      await expect(page.getByRole('navigation', { name: 'Pages of results' })).toBeInViewport();
      // The bar is right under the header of the site, the row of the tabs right under the bar,
      // and the filters right under that row
      const bar = await box(page.getByTestId('search-bar'));
      expect(Math.round(bar.y)).toBe(Math.round(header));
      await expect(page.getByTestId('search-field')).toBeInViewport();
      const row = await box(resultTabs(page));
      expect(Math.round(row.y)).toBe(Math.round(bar.y + bar.height));
      await expect(resultTab(page, 'Persons')).toBeInViewport();
      await expect(resultRange(page)).toBeInViewport();
      await expect(resultOrder(page, 'Relevance')).toBeInViewport();
      expect(Math.round((await box(filters(page))).y)).toBe(Math.round(row.y + row.height));
      // The results go under the row, not over it
      expect(await resultTabs(page).evaluate((element) => {
        const { left, top, width, height } = element.getBoundingClientRect();
        return element.contains(document.elementFromPoint(left + width / 2, top + height / 2));
      })).toBe(true);
      await expect(page.getByTestId('filters-heading')).toBeInViewport();
      await expect(facetSearch(page)).toBeInViewport();
      // The panel ends at the end of the screen
      expect(Math.round(await bottom(filters(page)))).toBeLessThanOrEqual(800);
    });

    // Lodewijk, 8 December: the lower part of the filters could not be reached. The panel was as
    // high as the view under the bar, but starts lower than that until the page has scrolled
    it('has the end of the filters on the screen at the top of the page, also when the page has nothing to scroll', async ({ page }) => {
      for (const path of ['/search?tab=persons&q=qqqxyzzy', '/search?tab=persons']) {
        await page.goto(path);
        await expectTabsCounted(page);
        await expect(facet(page, 'Map')).toBeVisible();
        const list = filterList(page);

        // To its end, also once the globe, which comes last and late, has made the list longer
        await expect.poll(async () => {
          await list.evaluate((element) => element.scrollTo(0, element.scrollHeight));
          return Math.round(await bottom(page.getByTestId('facet').last()));
        }, path).toBeLessThanOrEqual(801);
        expect(Math.round(await bottom(filters(page))), path).toBeLessThanOrEqual(800);
        await expect(page.getByTestId('facet').last().locator('> button[slot="trigger"]'), path).toBeInViewport();
      }
    });

    it('scrolls the filters in their panel, under their search field, which stays', async ({ page }) => {
      await open(page, '/search?tab=persons');
      const list = filterList(page);
      const field = await box(page.getByTestId('facet-search'));
      await expect(facet(page, 'Map').locator('canvas')).toBeAttached();
      expect(await list.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeGreaterThan(200);

      await list.evaluate((element) => element.scrollTo(0, element.scrollHeight));

      await expect(facet(page, 'Map').locator('canvas')).toBeInViewport();
      await expect(facet(page, 'Date').getByTestId('histogram')).not.toBeInViewport();
      expect((await box(page.getByTestId('facet-search'))).y).toBe(field.y);
      // The page itself has not moved
      expect(await page.evaluate(() => document.querySelector('.site-content')!.scrollTop)).toBe(0);
    });

    // Lodewijk, 8 December: the list on the right, where the line about the variants is
    it('keeps the variants with the bar: their line stays, and their list opens under it, on the right', async ({ page }) => {
      await open(page, '/search?q=paard');
      await pageSize(page, 50).click();
      await expect(results(page)).toHaveCount(50);
      await scrollToEnd(page);

      await expect(page.getByTestId('query-expansion')).toBeInViewport();
      await page.getByRole('button', { name: 'Show variants' }).click();

      const list = await box(page.getByRole('dialog', { name: 'Variants of the words' }));
      const bar = await box(page.getByTestId('search-field'));
      const line = await box(page.getByTestId('query-expansion'));
      // It ends where the line ends, which is where the bar ends, and is right under the line
      expect(Math.abs(list.x + list.width - (line.x + line.width))).toBeLessThanOrEqual(2);
      expect(Math.abs(list.x + list.width - (bar.x + bar.width))).toBeLessThanOrEqual(8);
      expect(list.x).toBeGreaterThan(bar.x + bar.width / 3);
      expect(list.y).toBeGreaterThanOrEqual(line.y + line.height);
      expect(list.y - (line.y + line.height)).toBeLessThanOrEqual(12);
    });

    it('keeps the + menu with the bar, where it can be used, when the page is scrolled', async ({ page }) => {
      await open(page, '/search?tab=persons');
      await pageSize(page, 50).click();
      await expect(results(page)).toHaveCount(50);
      await scrollToEnd(page);

      await page.getByTestId('query-builder-toggle').click();

      await expect(page.getByTestId('query-builder')).toBeInViewport();
      await expect(page.getByTestId('query-builder').getByRole('button', { name: 'Person', exact: true })).toBeInViewport();
    });
  });

  // Lodewijk, 8 December: the four orders of the documents were on two lines on a phone. They
  // are three small buttons now: the oldest and the newest first are one, with an arrow
  for (const width of [320, 360]) {
    it(`has the orders of the documents on one line, where each can be tapped, at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 760 });
      await open(page, '/search?q=batavia');
      const group = page.getByTestId('result-sort');
      const orders = group.getByRole('radio');

      await expect(orders).toHaveText(['Relevance', 'Date', 'Inv. no.']);
      const tops = await orders.evaluateAll((all) => all.map((order) => Math.round(order.getBoundingClientRect().top)));
      expect(new Set(tops).size).toBe(1);
      expect(await right(group)).toBeLessThanOrEqual(width);
      expect((await box(group)).width).toBeLessThan(250);
      await expect(group).toHaveCSS('border-radius', '4px');

      const order = resultOrder(page, 'Inventory number');
      const { x, y, width: wide, height } = await box(order);
      // The button itself is what is there, not the list under it
      expect(await order.evaluate((button, [left, top]) => button.contains(document.elementFromPoint(left, top)),
        [x + wide / 2, y + height / 2])).toBe(true);
      await order.click();
      await expect(order).toHaveAttribute('aria-checked', 'true');
    });
  }

  it('has a ring that shows on the white of the bar around a button of the bar with the focus', async ({ page }) => {
    await open(page, '/search?q=batavia');
    await page.getByTestId('search-field').getByRole('button', { name: 'Search', exact: true }).focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');

    // The teal of the design, 7.5 to 1 on white; the turquoise of the other rings is 2.2 to 1
    await expect(page.getByTestId('search-field').getByRole('button', { name: 'Search', exact: true }))
      .toHaveCSS('outline-color', 'rgb(18, 94, 100)');
  });

  describe('on a phone-width screen', () => {
    it.use({ viewport: { width: 390, height: 760 } });

    it('has the button of the filters in front of their search field, and opens the filters from the left', async ({ page }) => {
      await open(page, '/search?tab=ships');
      const button = page.getByRole('button', { name: 'Open filters' });
      const field = page.getByTestId('open-facet-search');

      // Under the tabs, the button at the left and the field behind it
      expect((await box(button)).x).toBeLessThan(20);
      expect((await box(field)).x).toBeGreaterThanOrEqual(await right(button));
      expect((await box(button)).y).toBeGreaterThanOrEqual(await bottom(tabList(page)));
      await expect(field).toHaveText('Search the filters');

      await button.click();

      // Against the left side, once it has come in
      await expect.poll(async () => (await box(page.getByRole('dialog'))).x).toBe(0);
      const panel = await box(page.getByRole('dialog'));
      expect(Math.round(panel.x + panel.width)).toBeLessThan(390);
      await expect(page.getByRole('dialog').getByTestId('filters-heading')).toHaveText('Filter ships');
      // The same row at the top of the panel: the button that closes it, in front of the field
      const close = page.getByRole('button', { name: 'Close filters' });
      expect((await box(close)).x).toBeLessThan(20);
      expect((await box(page.getByRole('dialog').getByTestId('facet-search'))).x).toBeGreaterThanOrEqual(await right(close));
      await expect(facetSearch(page)).not.toBeFocused();

      await close.click();
      await expect(page.getByRole('dialog')).toBeHidden();
    });

    it('opens the filters with their search field ready to type in, from the field under the tabs', async ({ page }) => {
      await open(page, '/search?tab=ships');

      await page.getByTestId('open-facet-search').click();

      await expect(facetSearch(page)).toBeFocused();
      await page.keyboard.type('texel');
      await expect(facet(page, 'Place').getByRole('row', { name: 'Texel', exact: true })).toBeVisible();
      // The field under the tabs has what was typed, when the panel is closed
      await page.getByRole('button', { name: 'Close filters' }).click();
      await expect(page.getByTestId('open-facet-search')).toHaveText('texel');
    });

    it('has the variants under the bar, where they scroll away, and the number and order of the results above the list', async ({ page }) => {
      await open(page, '/search?q=paard');
      const bar = page.getByTestId('search-bar');

      // Not in the bar that stays: on a phone the variants take three lines
      expect(await bar.getByTestId('query-expansion').count()).toBe(0);
      expect((await box(page.getByTestId('query-expansion'))).y).toBeGreaterThanOrEqual(await bottom(bar));
      expect(await bottom(page.getByTestId('query-expansion'))).toBeLessThanOrEqual((await box(tabList(page))).y);
      // Under the row of the filters, as before
      expect((await box(resultRange(page))).y).toBeGreaterThanOrEqual(await bottom(page.getByTestId('filters-row')));
    });

    // Lodewijk, 8 December: the two bars that stay took too much of a phone
    it('hides the search bar, the tabs and the row of the filters while the page scrolls down, and shows them when it scrolls up', async ({ page }) => {
      await open(page, '/search?tab=ships');
      const scroller = page.locator('.site-content');
      const scrollBy = (by: number) => scroller.evaluate((element, distance) => element.scrollBy(0, distance), by);
      const header = await bottom(page.locator('.site-header'));
      const bar = page.getByTestId('search-bar');
      const tabs = resultTabs(page);
      const row = page.getByTestId('filters-row');

      await scrollBy(700);
      // All three are above the view, and the results have the room
      await expect.poll(() => bottom(bar)).toBeLessThanOrEqual(header + 1);
      await expect.poll(() => bottom(tabs)).toBeLessThanOrEqual(header + 1);
      await expect.poll(() => bottom(row)).toBeLessThanOrEqual(header + 1);

      await scrollBy(-40);
      // Back at the top of the view: the tabs under the bar, and the row of the filters under the tabs
      await expect.poll(async () => Math.round((await box(bar)).y)).toBe(Math.round(header));
      await expect.poll(async () => Math.round((await box(tabs)).y)).toBe(Math.round(await bottom(bar)));
      await expect.poll(async () => Math.round((await box(row)).y)).toBe(Math.round(await bottom(tabs)));
      await expect(page.getByRole('button', { name: 'Open filters' })).toBeInViewport();

      // Typing brings the bar back too
      await scrollBy(300);
      await expect.poll(() => bottom(bar)).toBeLessThanOrEqual(header + 1);
      await page.getByTestId('query-builder-toggle').focus();
      await page.keyboard.press('Tab');
      await page.keyboard.type('x');
      await expect.poll(async () => Math.round((await box(bar)).y)).toBe(Math.round(header));
    });

    it('shows the button for the actions of the bar on the white of the bar, with a ring that shows there', async ({ page }) => {
      await open(page, '/search?q=batavia');
      const actions = page.getByTestId('search-field').getByRole('button', { name: 'Search actions' });

      // Black on white; a button of the design package is white, for a dark ground
      await expect(actions).toHaveCSS('color', 'rgb(12, 10, 9)');
      await actions.focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      await expect(actions).toBeFocused();
      await expect(actions).toHaveCSS('outline-color', 'rgb(18, 94, 100)');
      // Inside the button, which fills the end of the bar: outside it the ring would be on the dark page
      await expect(actions).toHaveCSS('outline-offset', '-2px');
      // The same for the +, at the other end of the bar
      const menu = page.getByTestId('search-field').getByRole('button', { name: 'Query builder' });
      await menu.focus();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Shift+Tab');
      await expect(menu).toBeFocused();
      await expect(menu).toHaveCSS('outline-color', 'rgb(18, 94, 100)');
      await expect(menu).toHaveCSS('outline-offset', '-2px');
    });

    it('keeps the order and the page sizes within the screen', async ({ page }) => {
      await open(page, '/search?tab=ships');

      await expect(resultOrder(page, 'Oldest first')).toBeInViewport();
      await pageSize(page, 50).scrollIntoViewIfNeeded();
      expect(await right(pageSize(page, 50))).toBeLessThanOrEqual(390);
    });
  });

  // A phone on its side is wide enough for the filters next to the results, and low
  describe('on a phone on its side', () => {
    it.use({ viewport: { width: 844, height: 390 } });

    it('hides the search bar while the page scrolls down, and gives its room to the filters and the results', async ({ page }) => {
      await open(page, '/search?tab=persons');
      const scroller = page.locator('.site-content');
      const scrollBy = (by: number) => scroller.evaluate((element, distance) => element.scrollBy(0, distance), by);
      const header = await bottom(page.locator('.site-header'));
      const bar = page.getByTestId('search-bar');

      await scrollBy(500);
      await expect.poll(() => bottom(bar)).toBeLessThanOrEqual(header + 1);
      await expect.poll(() => bottom(resultTabs(page))).toBeLessThanOrEqual(header + 1);
      // The panel of the filters is from the header to the end of the screen, and its last filter can be reached
      await expect.poll(async () => Math.round((await box(filters(page))).y)).toBe(Math.round(header));
      await filterList(page).evaluate((element) => element.scrollTo(0, element.scrollHeight));
      expect(Math.round(await bottom(page.getByTestId('facet').last()))).toBeLessThanOrEqual(391);

      await scrollBy(-40);
      await expect.poll(async () => Math.round((await box(bar)).y)).toBe(Math.round(header));
      await expect.poll(async () => Math.round((await box(resultTabs(page))).y)).toBe(Math.round(await bottom(bar)));
      await expect.poll(async () => Math.round((await box(filters(page))).y)).toBe(Math.round(await bottom(resultTabs(page))));
    });
  });
});
