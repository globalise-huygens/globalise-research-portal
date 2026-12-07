import { expect, test as it, type Locator, type Page } from '@playwright/test';
import {
  expectResultsLoaded, expectTabsCounted, facet, facetSearch, pageSize, queryReading, resultOrder, results, resultTab, resultTabs,
  selectedFilters, tabLabels,
} from './searchPage.ts';

const describe = it.describe;

const box = async (locator: Locator) => (await locator.boundingBox())!;
const right = async (locator: Locator) => { const { x, width } = await box(locator); return Math.round(x + width); };

async function open(page: Page, path: string) {
  await page.goto(path);
  await expectTabsCounted(page);
  await expectResultsLoaded(page);
}

// The row of tabs itself, without the room on both sides of it
const tabList = (page: Page) => resultTabs(page).getByRole('tablist');

// How the parts of the page line up (Lodewijk, 3 and 5 December; DECISIONS.md 116 and 241)
describe('search layout', () => {
  for (const width of [1920, 1440, 1100]) {
    describe(`at ${width} px`, () => {
      it.use({ viewport: { width, height: 900 } });

      it('shows every tab without scrolling, and ends the order, the results and the page sizes where the tabs end', async ({ page }) => {
        await open(page, '/search?tab=ships');
        const tabsRight = await right(tabList(page));

        for (const label of tabLabels) {
          const tab = await box(resultTab(page, label));
          expect(tab.x + tab.width, label).toBeLessThanOrEqual(tabsRight + 1);
          await expect(resultTab(page, label), label).toBeInViewport();
        }
        expect(await right(resultTab(page, width >= 1920 ? 'Concepts' : 'Ships'))).toBeCloseTo(tabsRight, -1);
        expect(await right(page.getByRole('radiogroup', { name: 'Order of the results' }))).toBeCloseTo(tabsRight, -1);
        expect(await right(page.getByRole('radiogroup', { name: 'Results per page' }))).toBeCloseTo(tabsRight, -1);
        expect(await right(results(page).first())).toBeCloseTo(tabsRight, -1);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      });

      it('has the filters as a panel against the left side, from the site header to the end of the page', async ({ page }) => {
        await open(page, '/search?q=batavia');

        // The search field of the filters is the first thing in the panel, above the search bar
        const field = await box(page.getByTestId('facet-search'));
        const bar = await box(page.getByTestId('search-field'));
        const header = await box(page.locator('.site-header'));
        expect(field.x).toBeLessThanOrEqual(24);
        expect(field.y - (header.y + header.height)).toBeLessThanOrEqual(24);
        expect(field.y).toBeLessThan(bar.y);
        expect(field.x + field.width).toBeLessThan(bar.x);
        await expect(facetSearch(page)).toHaveAttribute('placeholder', 'Search the filters');

        // With few filters too, the grey of the panel goes down to the end of the screen: the
        // frame of the page is that high, and the grey behind the filters fills its first column
        await page.goto('/search?q=qqqxyzzy');
        await expectTabsCounted(page);
        const frame = await page.getByRole('region', { name: 'Filters' }).evaluate((filters) => {
          const page = filters.parentElement!;
          return { bottom: Math.round(page.getBoundingClientRect().bottom), ground: getComputedStyle(page, '::before').backgroundColor };
        });
        expect(frame.bottom).toBe(900);
        expect(frame.ground).toBe('rgb(54, 54, 54)');
      });
    });
  }

  it('has the bar, the tabs and the results in the middle of the room next to the filters on a large screen', async ({ page }) => {
    await page.setViewportSize({ width: 2200, height: 900 });
    await open(page, '/search?q=batavia');
    const tabs = await box(tabList(page));
    const filters = await box(page.getByTestId('facet').first());
    const bar = await box(page.getByTestId('search-field'));
    const result = await box(results(page).first());

    // As much room between the filters and the results as right of the results
    const roomLeft = tabs.x - (filters.x + filters.width);
    const roomRight = 2200 - (tabs.x + tabs.width);
    expect(roomLeft).toBeGreaterThan(100);
    expect(Math.abs(roomLeft - roomRight)).toBeLessThanOrEqual(2);
    // The bar and a result start and end where the tabs do
    for (const part of [bar, result]) {
      expect(Math.abs(part.x - tabs.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(part.x + part.width - (tabs.x + tabs.width))).toBeLessThanOrEqual(1);
    }
    // The parchment under the results is wider than they are: it reaches from the filters to the edge of the screen
    const parchment = await box(results(page).first().locator('..'));
    expect(Math.abs(parchment.x - (filters.x + filters.width))).toBeLessThanOrEqual(1);
    expect(Math.round(parchment.x + parchment.width)).toBe(2200);
  });

  it('puts the tabs in one row on a wide screen, and four next to each other on a narrower one', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 900 });
    await open(page, '/search');
    expect((await box(resultTab(page, 'Conversions'))).y).toBe((await box(resultTab(page, 'Documents'))).y);

    await page.setViewportSize({ width: 1440, height: 900 });
    await expect.poll(async () => (await box(resultTab(page, 'Organisations'))).y).toBeGreaterThan((await box(resultTab(page, 'Documents'))).y);
    expect((await box(resultTab(page, 'Ships'))).y).toBe((await box(resultTab(page, 'Documents'))).y);
    expect((await box(resultTab(page, 'Organisations'))).x).toBe((await box(resultTab(page, 'Documents'))).x);
  });

  // The largest counts are those of a search for everything. Below 768 px a tab shows its count
  // without its name, which is there for a screen reader, one pixel wide
  it('shows what a tab shows whole, its name and its count or its count alone, at every width between a phone and a wide screen', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, '/search');

    for (const width of [320, 360, 520, 620, 700, 800, 920, 1000, 1040, 1280, 1600]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => resultTabs(page).getByRole('tab').evaluateAll((tabs) => tabs
        // A text that is one pixel wider than its room is cut short too: "337,8…"
        .filter((tab) => [...tab.querySelectorAll('span')]
          .some((text) => text.clientWidth > 1 && text.scrollWidth > text.clientWidth))
        .map((tab) => tab.textContent)), `at ${width} px`).toEqual([]);
    }
  });

  // Lodewijk, 4 December: straight edges, as most of the viewer has, on every width
  for (const width of [1920, 1100, 390]) {
    it(`has straight corners on the tabs, the order, the pages and the page sizes at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, '/search?q=batavia');

      const buttons = [
        resultTabs(page).getByRole('tab'),
        page.getByRole('radiogroup', { name: 'Order of the results' }),
        page.getByRole('radiogroup', { name: 'Order of the results' }).getByRole('radio'),
        page.getByRole('radiogroup', { name: 'Results per page' }),
        page.getByRole('radiogroup', { name: 'Results per page' }).getByRole('radio'),
        page.getByRole('navigation', { name: 'Pages of results' }).getByRole('button'),
      ];
      for (const kind of buttons) {
        const corners = await kind.evaluateAll((elements) => elements.map((element) => getComputedStyle(element).borderRadius));
        expect(corners.length).toBeGreaterThan(0);
        expect(new Set(corners)).toEqual(new Set(['0px']));
      }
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

  it('keeps no room for the selected filters when there are none, and shows them right under the line of the query', async ({ page }) => {
    await open(page, '/search?q=batavia');
    const bottomOf = async (locator: Locator) => { const { y, height } = await box(locator); return y + height; };
    const underLine = async () => (await box(tabList(page))).y - await bottomOf(queryReading(page));

    await expect(selectedFilters(page)).toBeHidden();
    const withoutFilters = await underLine();
    // "Expand words" and the room around it, and nothing else: no empty row, no line
    expect(withoutFilters).toBeLessThan(64);

    await open(page, '/search?q=batavia&date=1700:1750');
    const chip = selectedFilters(page).getByTestId('selected-filter');

    await expect(chip).toHaveText(/Date: 1700–1750/);
    const fromLine = (await box(chip)).y - await bottomOf(queryReading(page));
    expect(fromLine).toBeGreaterThanOrEqual(4);
    expect(fromLine).toBeLessThanOrEqual(12);
    // The tabs are lower by the chip and the room above it
    expect(await underLine() - withoutFilters).toBe((await box(chip)).height + fromLine);
    expect(await selectedFilters(page).evaluate((filters) => getComputedStyle(filters.parentElement!).borderBottomWidth)).toBe('0px');
  });

  it('keeps the room of the selected filters on a tab without them while another tab has them: the tabs stay where they are', async ({ page }) => {
    await open(page, '/search?q=batavia&places.country=Japan');
    await expect(selectedFilters(page)).toBeHidden();
    const { y } = await box(tabList(page));

    await resultTab(page, 'Places').click();

    await expect(selectedFilters(page).getByTestId('selected-filter')).toHaveText(/Country: Japan/);
    expect((await box(tabList(page))).y).toBe(y);

    await open(page, '/search?q=batavia');
    expect((await box(tabList(page))).y).toBeLessThan(y);
  });

  // The facets and the results scroll with the page; the shorter of the two stays (DECISIONS.md 138)
  describe('scrolling', () => {
    const scrollToEnd = (page: Page) => page.evaluate(() => {
      const scroller = document.querySelector('.site-content')!;
      scroller.scrollTop = scroller.scrollHeight;
    });

    it('keeps the end of the results in view while a longer list of facets scrolls on', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 800 });
      await open(page, '/search?tab=places&q=ambon');
      const pages = page.getByRole('navigation', { name: 'Pages of results' });
      await expect(facet(page, 'Map').locator('canvas')).toBeAttached();

      await scrollToEnd(page);

      // The end of both columns is at the end of the page
      await expect(pages).toBeInViewport();
      await expect(facet(page, 'Map').locator('canvas')).toBeInViewport();
      const lastResult = await box(results(page).last());
      expect(lastResult.y + lastResult.height).toBeLessThanOrEqual(800);
    });

    it('keeps the facets in view while a longer list of results scrolls on', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 800 });
      // The concepts have two short facets; fifty results are longer
      await open(page, '/search?tab=concepts');
      await pageSize(page, 50).click();
      await expect(results(page)).toHaveCount(50);

      await scrollToEnd(page);

      // The last facet has not scrolled away with the results
      await expect(results(page).last()).toBeInViewport();
      await expect(facet(page, 'Collection')).toBeInViewport();
    });

    const scrollBy = (page: Page, distance: number) => page.evaluate((by) => {
      document.querySelector('.site-content')!.scrollTop += by;
    }, distance);

    it('brings the top of a long list of facets back when the page scrolls up a little', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 600 });
      await open(page, '/search?tab=persons');
      await pageSize(page, 50).click();
      await expect(results(page)).toHaveCount(50);
      const facets = page.getByTestId('facet').first().locator('..');
      const view = await page.evaluate(() => document.querySelector('.site-content')!.clientHeight);
      // The facets are longer than the screen, and the results longer than the facets
      const longer = (await box(facets)).height - view;
      expect(longer).toBeGreaterThan(200);

      // Far down the results the end of the facets is in view, and their search field is not
      await scrollBy(page, longer + 1500);
      await expect(facetSearch(page)).not.toBeInViewport();

      // Scrolling up by what was out of view brings their top back, not the top of the page
      await scrollBy(page, -(longer + 50));
      await expect(facetSearch(page)).toBeInViewport();
      expect(await page.evaluate(() => document.querySelector('.site-content')!.scrollTop)).toBeGreaterThan(1000);
    });

    it('keeps a level where it is when it is opened and the facets become longer than the screen', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      // Three short facets, which fit on the screen, next to fifty results
      await open(page, '/search?tab=concepts');
      await pageSize(page, 50).click();
      await expect(results(page)).toHaveCount(50);
      await scrollBy(page, 900);
      const commodities = facet(page, 'Broader concept').getByRole('row', { name: 'commodities', exact: true });
      await expect(commodities).toBeInViewport();
      const before = (await box(commodities)).y;

      // Its first level and the levels below that: far more than fits
      await commodities.locator('button[slot="chevron"]').click();
      await expect(commodities).toHaveAttribute('aria-expanded', 'true');

      await expect.poll(async () => Math.abs((await box(commodities)).y - before)).toBeLessThanOrEqual(2);
      await expect(commodities).toBeInViewport();
    });
  });

  // The four orders of the documents don't fit on one line of the narrowest phones
  for (const width of [320, 360]) {
    it(`shows every order where it can be tapped, on a second line, at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 760 });
      await open(page, '/search?q=batavia');
      const order = resultOrder(page, 'Inventory number');
      const { x, y, width: wide, height } = await box(order);

      expect(x + wide).toBeLessThanOrEqual(width);
      // The button itself is what is there, not the list under it
      expect(await order.evaluate((button, [left, top]) => button.contains(document.elementFromPoint(left, top)),
        [x + wide / 2, y + height / 2])).toBe(true);
      await order.click();
      await expect(order).toHaveAttribute('aria-checked', 'true');

      // Every order has a border on its four sides: the last of the first line too, which is
      // not the last of the group (Lodewijk, 7 December; DECISIONS.md 255)
      for (const side of ['top', 'right', 'bottom', 'left']) {
        expect(await page.getByTestId('result-sort').getByRole('radio').evaluateAll((orders, name) =>
          orders.map((button) => getComputedStyle(button).getPropertyValue(`border-${name}-width`)), side), side)
          .toEqual(['1px', '1px', '1px', '1px']);
      }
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

    it('opens the filters on the right, where their button is', async ({ page }) => {
      await open(page, '/search?tab=ships');
      const button = page.getByRole('button', { name: 'Open filters' });
      expect((await box(button)).x).toBeGreaterThan(195);

      await button.click();

      const filters = await box(page.getByRole('dialog'));
      expect(Math.round(filters.x + filters.width)).toBe(390);
      expect(filters.x).toBeGreaterThan(0);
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

      await expect(resultOrder(page, 'Newest first')).toBeInViewport();
      await pageSize(page, 50).scrollIntoViewIfNeeded();
      expect(await right(pageSize(page, 50))).toBeLessThanOrEqual(390);
    });
  });
});
