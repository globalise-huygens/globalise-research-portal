import { expect, test as it, type Locator, type Page } from '@playwright/test';
import {
  expectUrlParams, pills, queryProblems, results, searchField, suggestionList, suggestions, textOf,
} from './searchPage.ts';

const describe = it.describe;

const rows = {
  Match: ['"exact phrase"', '* any letters', '? one letter', 'similar~1'],
  Combine: ['AND', 'OR', 'NOT', '( )', 'within N words', 'not as a …'],
  Documents: ['title:', 'year:', 'doctype:', 'archive:', 'inventory:', 'settlement:'],
  Mentions: [
    'person:', 'profession:', 'status:', 'identity:', 'role:',
    'place:', 'ship:', 'organisation:', 'polity:', 'voyage:', 'event:', 'concept:',
  ],
  Translation: ['translation:( … )'],
};

// The + menu of task 9: the query builder of the search bar (glob-portal-infomodel#122, section 2.2).
describe('query builder', () => {
  it('opens from a + at the start of the bar, with everything to search with', async ({ page }) => {
    await page.goto('/search');
    await expect(searchField(page)).toBeVisible();

    const button = (await menuButton(page).boundingBox())!;
    const bar = (await searchField(page).boundingBox())!;
    expect(button.x + button.width).toBeLessThanOrEqual(bar.x);
    await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'false');

    await menuButton(page).click();

    await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'true');
    for (const [label, items] of Object.entries(rows)) {
      await expect(menuRow(page, label).getByRole('button')).toHaveText(items);
    }

    await menuButton(page).click();

    await expect(menu(page)).toBeHidden();
  });

  it('writes an item at the cursor, with the cursor where its value goes, and suggests for the value', async ({ page }) => {
    await openMenu(page);

    await menuItem(page, 'place:').click();

    await expect(searchField(page)).toHaveText('place:');
    await expect(searchField(page)).toBeFocused();
    await expect(suggestions(page).first()).toContainText('Type a value for “place:”');

    await page.keyboard.type('batav');
    await suggestions(page, 'Jakarta').click();

    await expect(pills(page)).toContainText(['Jakarta']);
    // The menu stays open for the next item, which goes after the pill
    await menuItem(page, 'title:').click();
    await page.keyboard.type('missive');
    expect(await textOf(page)).toMatch(/^@\{place\|[^}]+\} title:missive$/);
  });

  it('writes at the end of a query that the page opened with', async ({ page }) => {
    await openMenu(page, 'paard');

    await menuItem(page, 'title:').click();
    await page.keyboard.type('missive');

    expect(await textOf(page)).toBe('paard title:missive');
  });

  it('writes another field in place of a field that still waits for its value', async ({ page }) => {
    await openMenu(page, 'paard');

    await menuItem(page, 'place:').click();
    await expect(suggestions(page).first()).toContainText('Type a value for “place:”');
    await page.keyboard.press('Escape');
    await menuItem(page, 'settlement:').click();

    await expect(suggestions(page).first()).toContainText('Type a value for “settlement:”');
    expect(await textOf(page)).toBe('paard settlement:');
  });

  it('opens the hierarchy of the events and of the concepts', async ({ page }) => {
    await openMenu(page);

    await menuItem(page, 'event:').click();
    await openSuggestion(suggestions(page, 'Trade & finance'));
    await suggestions(page, '↓ Payment').click();

    expect(await textOf(page)).toBe('event:Payment ');

    await page.keyboard.press('End');
    await menuItem(page, 'profession:').click();

    // The top of the hierarchy of the occupations: every line can be opened
    await expect(suggestionList(page).locator('.cm-suggestion-open').first()).toBeVisible();
  });

  describe('with a part of the query selected', () => {
    it('puts the selection within N words, with the number selected to change it', async ({ page }) => {
      await openMenu(page, 'place:Batavia event:Payment year:1680');
      await select(page, 0, 'place:Batavia event:Payment'.length);

      await menuItem(page, 'within N words').click();
      await page.keyboard.type('9');

      expect(await textOf(page)).toBe('(place:Batavia event:Payment)~9 year:1680');
    });

    it('adds NOT IN after the selection, and lists what the text can be tagged as', async ({ page }) => {
      await openMenu(page, 'batavia zadel');
      await select(page, 0, 'batavia'.length);

      await menuItem(page, 'not as a …').click();

      await expect(suggestions(page)).toHaveText([
        /Pick what the text is not tagged as/, /Person/, /Place/, /Ship/, /Organisation/, /Voyage/, /Event/,
      ]);

      await suggestions(page, 'Place').click();

      expect(await textOf(page)).toBe('batavia NOT IN place zadel');
      await expect(queryProblems(page)).toBeHidden();
    });

    it('writes OR between the terms, brackets around them and NOT before them', async ({ page }) => {
      await openMenu(page, 'paard ezel zadel mast');

      await select(page, 0, 'paard ezel'.length);
      await menuItem(page, 'OR').click();
      await select(page, 0, 'paard OR ezel'.length);
      await menuItem(page, '( )').click();
      await select(page, '(paard OR ezel) '.length, 'zadel mast'.length);
      await menuItem(page, 'NOT').click();

      expect(await textOf(page)).toBe('(paard OR ezel) NOT (zadel mast)');
    });

    it('makes the selection the value of a field', async ({ page }) => {
      await openMenu(page, 'paard batavia');
      await select(page, 'paard '.length, 'batavia'.length);

      await menuItem(page, 'place:').click();

      await expect(suggestions(page, 'Jakarta')).toBeVisible();
      expect(await textOf(page)).toBe('paard place:batavia');
    });

    it('puts quotes around more than one word that becomes a value, and suggests for all of it', async ({ page }) => {
      await openMenu(page, 'paard goede hoop');
      await select(page, 'paard '.length, 'goede hoop'.length);

      await menuItem(page, 'place:').click();

      await expect(suggestions(page, 'Cape of Good Hope')).toBeVisible();
      expect(await textOf(page)).toBe('paard place:"goede hoop"');
    });

    it('opens no suggestions after an operator, which leaves nothing to pick', async ({ page }) => {
      await openMenu(page, 'paard ezel');
      await select(page, 0, 'paard ezel'.length);

      await menuItem(page, 'OR').click();

      await expect(searchField(page)).toBeFocused();
      // Long enough for a list to open
      await page.waitForTimeout(1000);
      await expect(suggestionList(page)).toBeHidden();
    });
  });

  describe('with nothing selected', () => {
    it('writes an operator with the cursor inside it', async ({ page }) => {
      await openMenu(page);

      await menuItem(page, 'within N words').click();
      await page.keyboard.type('paard zadel');
      await page.keyboard.press('End');
      await menuItem(page, '"exact phrase"').click();
      await page.keyboard.type('wilde paarden');
      await page.keyboard.press('End');
      await menuItem(page, 'NOT').click();
      await page.keyboard.type('ezel');

      expect(await textOf(page)).toBe('(paard zadel)~5 "wilde paarden" NOT ezel');
    });

    it('leaves the cursor before NOT IN when no term is there yet', async ({ page }) => {
      await openMenu(page);

      await menuItem(page, 'not as a …').click();
      await page.keyboard.type('batavia');

      expect(await textOf(page)).toBe('batavia NOT IN ');
    });

    it('writes a wildcard right after the letters before the cursor', async ({ page }) => {
      await openMenu(page);
      await searchField(page).click();
      await page.keyboard.type('slav');

      await menuItem(page, '* any letters').click();

      expect(await textOf(page)).toBe('slav*');
    });
  });

  it('builds (place:Batavia event:Payment)~5 year:1680-1690 with the menu and the suggestions, and runs it', async ({ page }) => {
    await openMenu(page);

    await menuItem(page, 'within N words').click();
    await menuItem(page, 'place:').click();
    await page.keyboard.type('Batavia');
    // Batavia is a name of the place Jakarta
    await suggestions(page, 'Jakarta').click();
    await menuItem(page, 'event:').click();
    await openSuggestion(suggestions(page, 'Trade & finance'));
    await suggestions(page, '↓ Payment').click();
    // A year is about the whole document: it is written after the brackets that the cursor is in
    await menuItem(page, 'year:').click();
    await page.keyboard.type('1680-1690');

    expect(await textOf(page)).toMatch(/^\(@\{place\|place%3AGLOB2_894\|Jakarta\} event:Payment \)~5 year:1680-1690$/);

    await page.keyboard.press('Enter');

    await expect(queryProblems(page)).toBeHidden();
    await expect(results(page).first()).toBeVisible();
    await expect(page.getByTestId('snippet').first()).toBeVisible();
    await expectUrlParams(page, { q: '(@{place|place%3AGLOB2_894|Jakarta} event:Payment )~5 year:1680-1690' });
    // A search closes the menu
    await expect(menu(page)).toBeHidden();
  });

  it('says in a line what every item does, with an example to try', async ({ page }) => {
    await openMenu(page);
    const items = Object.values(rows).flat();

    await expect(detail(page)).toContainText('Point at an item to see what it does');
    for (const item of items.filter((label) => !label.startsWith('translation'))) {
      await menuItem(page, item).focus();

      await expect(detail(page).locator('p code')).toHaveText(item);
      await expect(detail(page).locator('p')).toHaveText(/ \S.{20,}\.$/);
      await expect(detail(page).getByRole('button', { name: /^Try / })).toBeVisible();
    }

    // With the pointer too
    await menuItem(page, 'identity:').hover();

    await expect(detail(page)).toContainText('The ethno-religious appellation of a person: how the Company labelled');
    await expect(detail(page).getByRole('button')).toHaveText('Try identity:Chinees');
  });

  it('searches for the example of an item with one click', async ({ page }) => {
    await openMenu(page, 'paard');

    await menuItem(page, 'within N words').hover();
    await detail(page).getByRole('button', { name: 'Try (place:Batavia event:Payment)~5' }).click();

    await expectUrlParams(page, { q: '(place:Batavia event:Payment)~5' });
    await expect(results(page).first()).toBeVisible();
    await expect(page.getByTestId('snippet').first()).toBeVisible();
    await expect(menu(page)).toBeHidden();
    expect(await textOf(page)).toBe('(place:Batavia event:Payment)~5');
    // The query before is a step back
    await page.goBack();
    await expectUrlParams(page, { q: 'paard' });
  });

  it('puts the example in the bar also when it is the query that was searched last', async ({ page }) => {
    await openMenu(page, 'slav*');
    await searchField(page).press('End');
    await page.keyboard.type(' zadel');

    await menuItem(page, '* any letters').hover();
    await detail(page).getByRole('button', { name: 'Try slav*' }).click();

    await expect(menu(page)).toBeHidden();
    expect(await textOf(page)).toBe('slav*');
  });

  it('shows the translation as not searchable yet, and leaves the bar as it is', async ({ page }) => {
    await openMenu(page);
    const translation = menuItem(page, 'translation:( … )');

    await expect(translation).toHaveAttribute('aria-disabled', 'true');
    await translation.focus();
    await page.keyboard.press('Enter');

    await expect(detail(page)).toContainText('Translations are not searchable yet.');
    await expect(detail(page).getByRole('button')).toBeHidden();
    await expect(searchField(page)).toHaveText('');
  });

  it('links to the search guide', async ({ page }) => {
    await openMenu(page);
    const link = menu(page).getByRole('link', { name: 'Search guide' });

    await expect(link).toHaveAttribute('href', '/content/searching');
    const [guide] = await Promise.all([page.waitForEvent('popup'), link.click()]);

    await expect(guide.getByRole('heading', { level: 1, name: 'Searching' })).toBeVisible();
    // The search stays as it was
    await expect(menu(page)).toBeVisible();
  });

  it('takes back an item with one undo', async ({ page }) => {
    await openMenu(page);

    await menuItem(page, '( )').click();
    await menuItem(page, 'title:').click();
    await expect(searchField(page)).toHaveText('(title:)');
    await page.getByRole('button', { name: 'Undo search edit' }).click();

    await expect(searchField(page)).toHaveText('()');
  });

  describe('with the keyboard', () => {
    it('opens with Enter on the +, and moves through the items with the arrow keys', async ({ page }) => {
      await page.goto('/search');
      await expect(searchField(page)).toBeVisible();

      await menuButton(page).focus();
      await page.keyboard.press('Enter');

      await expect(menuItem(page, '"exact phrase"')).toBeFocused();

      await page.keyboard.press('ArrowRight');
      await expect(menuItem(page, '* any letters')).toBeFocused();
      await page.keyboard.press('ArrowLeft');
      await expect(menuItem(page, '"exact phrase"')).toBeFocused();

      await page.keyboard.press('ArrowDown');
      await expect(menuItem(page, 'AND')).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await expect(menuItem(page, 'title:')).toBeFocused();
      await page.keyboard.press('ArrowUp');
      await expect(menuItem(page, 'AND')).toBeFocused();
      // The line under the menu follows the focus
      await expect(detail(page)).toContainText('Both terms.');
    });

    it('writes the item with Enter, and closes with Escape before the bar is cleared', async ({ page }) => {
      await openMenu(page);

      await menuItem(page, 'place:').focus();
      await page.keyboard.press('Enter');

      await expect(searchField(page)).toBeFocused();
      await expect(searchField(page)).toHaveText('place:');
      await expect(suggestionList(page)).toBeVisible();

      // Escape closes the suggestions first, then the menu, and only then clears the bar
      await page.keyboard.press('Escape');
      await expect(suggestionList(page)).toBeHidden();
      await expect(menu(page)).toBeVisible();

      await page.keyboard.press('Escape');
      await expect(menu(page)).toBeHidden();
      await expect(searchField(page)).toHaveText('place:');

      await page.keyboard.press('Escape');
      await expect(searchField(page)).toHaveText('');
    });

    it('goes from an item to its example with Tab, and searches it with Enter', async ({ page }) => {
      await openMenu(page);

      await menuItem(page, 'settlement:').focus();
      await page.keyboard.press('Tab');

      await expect(detail(page).getByRole('button', { name: 'Try settlement:Ternate' })).toBeFocused();

      // Back to the item that had the focus, not to the first
      await page.keyboard.press('Shift+Tab');
      await expect(menuItem(page, 'settlement:')).toBeFocused();

      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');

      await expectUrlParams(page, { q: 'settlement:Ternate' });
      await expect(searchField(page)).toBeFocused();
    });

    it('closes with Escape in the menu, and goes back to the bar', async ({ page }) => {
      await openMenu(page);

      await menuItem(page, 'OR').focus();
      await page.keyboard.press('Escape');

      await expect(menu(page)).toBeHidden();
      await expect(searchField(page)).toBeFocused();
    });
  });

  describe('on a phone', () => {
    it.use({ viewport: { width: 390, height: 844 } });

    it('fits the screen, and writes in the bar', async ({ page }) => {
      await openMenu(page);

      for (const [label, items] of Object.entries(rows)) {
        await expect(menuRow(page, label).getByRole('button')).toHaveText(items);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const box = (await menu(page).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(390);

      await menuItem(page, 'settlement:').click();

      await expect(searchField(page)).toHaveText('settlement:');
      await expect(suggestions(page).first()).toContainText('Type a value for “settlement:”');
      await page.keyboard.type('bat');
      await expect(suggestions(page, 'Batavia')).toBeVisible();
    });
  });
});

function menuButton(page: Page): Locator {
  return page.getByTestId('query-builder-toggle');
}

function menu(page: Page): Locator {
  return page.getByTestId('query-builder');
}

function menuRow(page: Page, label: string): Locator {
  return menu(page).getByRole('group', { name: label, exact: true });
}

function menuItem(page: Page, label: string): Locator {
  return menu(page).getByRole('button', { name: label, exact: true });
}

// The line under the items, about the item under the pointer or with the focus
function detail(page: Page): Locator {
  return page.getByTestId('query-builder-detail');
}

// Opens the search page, with a query or without, and the menu. The bar is there once the page works
async function openMenu(page: Page, query?: string) {
  await page.goto(query === undefined ? '/search' : `/search?q=${encodeURIComponent(query)}`);
  await expect(searchField(page)).toBeVisible();
  await menuButton(page).click();
  await expect(menu(page)).toBeVisible();
}

// Selects a part of the query with the keyboard: so many characters, from so far into the query
async function select(page: Page, from: number, length: number) {
  await searchField(page).press('ControlOrMeta+Home');
  for (let step = 0; step < from; step++) {
    await page.keyboard.press('ArrowRight');
  }
  for (let step = 0; step < length; step++) {
    await page.keyboard.press('Shift+ArrowRight');
  }
}

// Opens what is below a suggestion, with the button at its end
async function openSuggestion(suggestion: Locator) {
  await suggestion.locator('.cm-suggestion-open').click();
}
