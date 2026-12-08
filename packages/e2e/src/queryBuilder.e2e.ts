import { expect, test as it, type Locator, type Page } from '@playwright/test';
import {
  expectUrlParams, pills, queryProblems, queryReading, results, searchField, suggestionList, suggestions, textOf,
} from './searchPage.ts';

const describe = it.describe;

const rows = {
  Keywords: ['"exact phrase"', '"loose phrase"~1', '* any letters', '? one letter', 'similar~1'],
  Combine: ['AND', 'OR', 'NOT', '( )', 'within N words', 'not as a …'],
  Mentions: ['Person', 'Place', 'Ship', 'Organisation', 'Event', 'Concept'],
  'Document metadata': ['title:', 'year:', 'doctype:', 'archive:', 'inventory:', 'settlement:'],
  Translation: ['translation:( … )'],
};

// The second level of a thing: its own field, and the fields that belong to it
const fieldsOf = {
  Person: ['person:', 'profession:', 'status:', 'identity:', 'role:'],
  Place: ['place:', 'origin:', 'country:', 'polity:'],
  Ship: ['ship:', 'voyage:'],
  Concept: ['concept:', 'scheme:', 'collection:'],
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

    await menuItem(page, 'Place').click();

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

    await menuItem(page, 'Place').click();
    await expect(suggestions(page).first()).toContainText('Type a value for “place:”');
    await page.keyboard.press('Escape');
    await menuItem(page, 'settlement:').click();

    await expect(suggestions(page).first()).toContainText('Type a value for “settlement:”');
    expect(await textOf(page)).toBe('paard settlement:');
  });

  // The design colleague, 7 December: a thing that is chosen could not be given up
  it('closes a thing that is clicked again, and takes its field out of the bar where it has no value', async ({ page }) => {
    await openMenu(page, 'paard');

    await menuItem(page, 'Person').click();
    await expect(menuItem(page, 'Person')).toHaveAttribute('aria-expanded', 'true');
    await expect(secondLevel(page)).toBeVisible();
    expect(await textOf(page)).toBe('paard person:');

    await menuItem(page, 'Person').click();

    await expect(menuItem(page, 'Person')).toHaveAttribute('aria-expanded', 'false');
    await expect(secondLevel(page)).toHaveCount(0);
    await expect(searchField(page)).toHaveText(/^paard\s*$/);
    await expect(suggestionList(page)).toBeHidden();

    // A field that has a value is a query already: it stays, and the second level closes.
    // Typing folded the menu: its groups come back with "Build a search"
    await menuItem(page, 'Place').click();
    await page.keyboard.type('batav');
    await page.getByTestId('query-builder-unfold').click();
    await menuItem(page, 'Place').click();
    await expect(secondLevel(page)).toHaveCount(0);
    expect((await textOf(page)).trim()).toBe('paard place:batav');
  });

  // The design colleague, 7 December: the autocomplete was in the way of the menu. And Lodewijk,
  // the same day: the open menu with the list under it was a bit much
  it('folds while something is typed in the bar, with the suggestions right under it, and unfolds with "Build a search"', async ({ page }) => {
    await openMenu(page, 'paard');
    const open = (await menu(page).boundingBox())!;
    await menuItem(page, 'Person').click();
    // What the menu writes itself is no typing
    await expect(page.getByTestId('query-builder-unfold')).toHaveCount(0);
    await expect(menuItem(page, 'Place')).toBeVisible();

    await page.keyboard.type('jan');
    await expect(suggestions(page).nth(2)).toBeVisible();

    // One line that says where one is, and the second level of the person
    await expect(page.getByTestId('query-builder-trail')).toHaveText('Keywords · Combine · Mentions › Person · Document metadata · Translation');
    await expect(menuItem(page, 'Place')).toHaveCount(0);
    await expect(detail(page)).toHaveCount(0);
    await expect(secondLevel(page).getByRole('button', { name: /A word in person mentions/ })).toBeVisible();
    const folded = (await menu(page).boundingBox())!;
    expect(folded.height).toBeLessThan(open.height / 2);
    // The list is under the menu, not over it, and ends on the screen
    const list = (await suggestionList(page).boundingBox())!;
    expect(list.y).toBeGreaterThanOrEqual(folded.y + folded.height);
    expect(list.y - (folded.y + folded.height)).toBeLessThan(24);
    expect(list.y + list.height).toBeLessThanOrEqual(page.viewportSize()!.height);

    // A way to search of the second level still writes in the bar, and leaves the menu folded
    await page.keyboard.press('Escape');
    await page.getByTestId('query-builder-unfold').click();
    await expect(menuItem(page, 'Place')).toBeVisible();
    await expect(detail(page)).toBeVisible();
    expect((await menu(page).boundingBox())!.height).toBeGreaterThan(folded.height * 2);
  });

  it('stays open while words are typed, and unfolds by itself when a value is picked or taken away', async ({ page }) => {
    await openMenu(page, 'paard');

    // Words: the items of the menu are for those
    await searchField(page).click();
    await page.keyboard.press('End');
    await page.keyboard.type(' zadel');
    await expect(menuItem(page, 'OR')).toBeVisible();
    await expect(page.getByTestId('query-builder-unfold')).toHaveCount(0);

    // A value: folded while it is typed, and unfolded once a suggestion is picked for it
    await menuItem(page, 'Person').click();
    await page.keyboard.type('swaardecr');
    await expect(page.getByTestId('query-builder-unfold')).toBeVisible();
    await suggestions(page, /Swaardecroon|Zwaardecroon/).first().click();
    await expect(pills(page)).toHaveCount(1);
    await expect(page.getByTestId('query-builder-unfold')).toHaveCount(0);
    await expect(menuItem(page, 'OR')).toBeVisible();

    // A value that is typed by hand folds the menu too, and taking it away unfolds it
    await page.keyboard.type('place:bat');
    await expect(page.getByTestId('query-builder-trail')).toHaveText('Keywords · Combine · Mentions › Person · Document metadata · Translation');
    for (const _letter of 'place:bat') {
      await page.keyboard.press('Backspace');
    }
    await expect(page.getByTestId('query-builder-unfold')).toHaveCount(0);
  });

  describe('the second level', () => {
    // Lodewijk, 8 December: an error in Chrome, where scrolling returns a promise, which an
    // effect of the menu handed to React as its clean-up
    it('opens and changes without an error in a browser whose scrolling returns a promise', async ({ page }) => {
      await page.addInitScript(() => {
        // Called on the element again, below
        // eslint-disable-next-line @typescript-eslint/unbound-method
        const native = Element.prototype.scrollIntoView;
        Object.defineProperty(Element.prototype, 'scrollIntoView', {
          value(this: Element, options?: boolean | ScrollIntoViewOptions) {
            native.call(this, options);
            return Promise.resolve();
          },
        });
      });
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
      await openMenu(page, 'paard');

      await menuItem(page, 'Place').click();
      await menuItem(page, 'origin:').click();
      await menuItem(page, 'Person').click();

      await expect(secondLevel(page).getByRole('button', { name: 'profession:', exact: true })).toBeVisible();
      expect(await textOf(page)).toBe('paard person:');
      expect(errors.filter((text) => /clean-up|destroy is not a function|must not return/.test(text))).toEqual([]);
    });

    it('opens for a thing that is clicked, with its own field and the fields that belong to it', async ({ page }) => {
      await openMenu(page);

      await expect(secondLevel(page)).toBeHidden();
      for (const [thing, fields] of Object.entries(fieldsOf)) {
        await menuItem(page, thing).click();

        await expect(menuItem(page, thing)).toHaveAttribute('aria-expanded', 'true');
        await expect(secondLevel(page).getByRole('group', { name: `The fields of ${thing.toLowerCase()}` }).getByRole('button')).toHaveText(fields);
      }
      // An item that is no thing closes it
      await menuItem(page, 'AND').click();
      await expect(secondLevel(page)).toBeHidden();
    });

    it('writes a field of a thing in place of the field of the thing itself', async ({ page }) => {
      await openMenu(page, 'paard');

      await menuItem(page, 'Place').click();
      await expect(searchField(page)).toHaveText(/place:$/);
      await menuItem(page, 'origin:').click();
      await expect(detail(page)).toContainText('A word that is named after a place, such as Javaan');
      await page.keyboard.type('javaan');

      // While the value is typed the menu is folded: the line about the item is gone, and the
      // second level still shows which field of the place is written
      await expect(page.getByTestId('query-builder-trail')).toContainText('Mentions › Place');
      await expect(detail(page)).toHaveCount(0);
      await expect(secondLevel(page).getByRole('button', { name: 'origin:', exact: true })).toBeVisible();
      expect(await textOf(page)).toBe('paard origin:javaan');
    });

    it('says in which ways a mention can be searched, and writes each of them', async ({ page }) => {
      await openMenu(page, 'paard');
      const ways = secondLevel(page).getByRole('group', { name: 'Ways to search' }).getByRole('button');

      await menuItem(page, 'Person').click();
      await expect(ways).toHaveText([/^A known person\s*person:$/, /^Any person\s*person:\*$/, /^A word in person mentions\s*person:\*…\*$/]);

      // Any person, in place of the field that waited for a name
      await ways.nth(1).click();
      expect(await textOf(page)).toBe('paard person:* ');
      // Reading the text selects it
      await page.keyboard.press('End');

      // A word anywhere in the mentions of a person: the cursor is between the wildcards
      await ways.nth(2).click();
      await page.keyboard.type('pietersz');
      expect(await textOf(page)).toBe('paard person:* person:*pietersz*');
      await expect(queryProblems(page)).toBeHidden();
    });

    it('lists the events as a tree: a category opens its types, and a type is written in the bar', async ({ page }) => {
      await openMenu(page);

      await menuItem(page, 'Event').click();

      // The values are picked in the menu, so the bar does not list them too
      await expect(searchField(page)).toHaveText('event:');
      await expect(tree(page).first().getByRole('button').first()).toHaveText(/Movement & transport/);
      // The six categories of the event ontology that the index has event types for
      await expect(tree(page).first().getByRole('button')).toHaveCount(6);
      await expect(suggestionList(page)).toBeHidden();

      await treeValue(page, 'Possession, trade, finances').click();
      await expect(treeValue(page, 'Possession, trade, finances')).toHaveAttribute('aria-expanded', 'true');
      await expect(tree(page).nth(1).getByRole('button')).toHaveText([
        'All of “Possession, trade, finances”', 'Acquisition', 'Declared acquisition', 'Payment', 'Purchase', 'Production', 'Possession', 'Obligation',
      ]);
      // The dynamic events of the category, and after a line the static events that they lead to
      await expect(tree(page).nth(1)).toHaveText(/dynamic\s*Acquisition.*Purchase\s*Production\s*static\s*Possession\s*Obligation$/);
      // What the two kinds are, in a tooltip as those of the viewer
      await tree(page).nth(1).getByText('static', { exact: true }).hover();
      await expect(page.getByRole('tooltip')).toHaveText(/situations that hold for some time/);
      await expect(page.getByRole('tooltip')).toHaveClass(/tooltip/);

      await treeValue(page, 'Payment').click();
      expect(await textOf(page)).toBe('event:Payment ');
      await page.keyboard.press('End');

      // A whole category
      await treeValue(page, 'All of “Possession, trade, finances”').click();
      expect(await textOf(page)).toBe('event:Payment event:"Possession, trade, finances" ');
      await expect(queryProblems(page)).toBeHidden();
    });

    it('lists the concepts of a field as a tree, level by level, and writes a concept as a pill', async ({ page }) => {
      await openMenu(page);

      await menuItem(page, 'Person').click();
      await menuItem(page, 'profession:').click();
      await treeValue(page, 'occupations by activity group').click();
      await treeValue(page, 'commerce and finance').click();

      await expect(tree(page)).toHaveCount(3);
      await treeValue(page, 'All of “commerce and finance”').click();

      await expect(pills(page)).toContainText(['commerce and finance']);
      expect(await textOf(page)).toMatch(/^@\{profession\|[^}]+\} $/);
    });
  });

  describe('with a part of the query selected', () => {
    it('puts the selection within N words, with the number selected to change it', async ({ page }) => {
      await openMenu(page, 'place:Batavia event:Payment year:1680');
      await select(page, 0, 'place:Batavia event:Payment'.length);

      await menuItem(page, 'within N words').click();
      await page.keyboard.type('9');

      expect(await textOf(page)).toBe('(place:Batavia event:Payment)~9 year:1680');
    });

    it('makes the selection a loose phrase, with the number selected to change it', async ({ page }) => {
      await openMenu(page, 'wilde paarden zadel');
      await select(page, 0, 'wilde paarden'.length);

      await menuItem(page, '"loose phrase"~1').click();
      await page.keyboard.type('2');

      expect(await textOf(page)).toBe('"wilde paarden"~2 zadel');
      await expect(queryProblems(page)).toBeHidden();
    });

    it('adds NOT IN after the selection, and lists what the text can be tagged as', async ({ page }) => {
      await openMenu(page, 'batavia zadel');
      await select(page, 0, 'batavia'.length);

      await menuItem(page, 'not as a …').click();

      await expect(suggestions(page)).toHaveText([
        /Pick what the text is not tagged as/, /Person/, /Place/, /Origin/, /Ship/, /Organisation/, /Voyage/, /Event/,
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

      await menuItem(page, 'Place').click();

      await expect(suggestions(page, 'Jakarta')).toBeVisible();
      expect(await textOf(page)).toBe('paard place:batavia');
    });

    it('puts quotes around more than one word that becomes a value, and suggests for all of it', async ({ page }) => {
      await openMenu(page, 'paard goede hoop');
      await select(page, 'paard '.length, 'goede hoop'.length);

      await menuItem(page, 'Place').click();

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

  it('builds (place:Batavia event:Payment)~5 year:1680-1690 with the menu, its tree and the suggestions, and runs it', async ({ page }) => {
    await openMenu(page);

    await menuItem(page, 'within N words').click();
    await menuItem(page, 'Place').click();
    await page.keyboard.type('Batavia');
    // Batavia is a name of the place Jakarta
    await suggestions(page, 'Jakarta').click();
    await menuItem(page, 'Event').click();
    await treeValue(page, 'Possession, trade, finances').click();
    await treeValue(page, 'Payment').click();
    // A year is about the whole document: it is written after the brackets that the cursor is in
    await menuItem(page, 'year:').click();
    await page.keyboard.type('1680-1690');

    expect(await textOf(page)).toMatch(/^\(@\{place\|place%3AGLOB2_894\|Jakarta\} event:Payment \)~5 year:1680-1690$/);
    // The line under the bar reads what was built
    await expect(queryReading(page)).toHaveText('Documents with the place “Jakarta” within 5 words of a payment, from 1680–1690');

    await page.keyboard.press('Enter');

    await expect(queryProblems(page)).toBeHidden();
    await expect(results(page).first()).toBeVisible();
    await expect(page.getByTestId('snippet').first()).toBeVisible();
    await expectUrlParams(page, { q: '(@{place|place%3AGLOB2_894|Jakarta} event:Payment )~5 year:1680-1690' });
    // A search closes the menu
    await expect(menu(page)).toBeHidden();
  });

  it('has a heading per group, and shows a field with the icon of its pills', async ({ page }) => {
    await openMenu(page);

    await expect(menu(page).getByRole('heading', { level: 2 })).toHaveText('Build a search');
    await expect(menu(page).getByRole('heading', { level: 3 })).toHaveText(Object.keys(rows));
    await expect(menuRow(page, 'Mentions')).toContainText('What is tagged in the text');
    await expect(menuItem(page, 'Place').locator('svg')).toBeVisible();
    await expect(menuItem(page, 'title:').locator('svg')).toHaveCount(0);
  });

  it('says in a line what every item does, with an example to try', async ({ page }) => {
    await openMenu(page);
    const items = Object.values(rows).flat();

    // With nothing to tell about: the ways of searching
    await expect(detail(page)).toContainText('Point at an item to see what it does');
    // The wording for a finger is for a screen without a pointer
    await expect(detail(page).getByText('Tap an item')).toBeHidden();
    await expect(detail(page)).toContainText('A keyword is searched in all of the text. A mention is what is tagged in it');
    for (const item of items.filter((label) => !label.startsWith('translation'))) {
      await menuItem(page, item).focus();

      // A thing is told about as its field is written
      await expect(detail(page).locator('p code')).toHaveText(rows.Mentions.includes(item) ? `${item.toLowerCase()}:` : item);
      await expect(detail(page).locator('p')).toHaveText(/ \S.{20,}\.$/);
      await expect(detail(page).getByRole('button', { name: /^Try / })).toBeVisible();
    }

    // With the pointer too, for a field of the second level
    await menuItem(page, 'Person').click();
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
      await expect(menuItem(page, '"loose phrase"~1')).toBeFocused();
      await page.keyboard.press('ArrowLeft');
      await expect(menuItem(page, '"exact phrase"')).toBeFocused();

      await page.keyboard.press('ArrowDown');
      await expect(menuItem(page, 'AND')).toBeFocused();
      // The line under the menu follows the focus
      await expect(detail(page)).toContainText('Both terms.');
      await page.keyboard.press('ArrowDown');
      await expect(menuItem(page, 'Person')).toBeFocused();
      await page.keyboard.press('ArrowUp');
      await expect(menuItem(page, 'AND')).toBeFocused();

      // The second level is reached with the same keys
      await menuItem(page, 'Person').focus();
      await page.keyboard.press('Enter');
      await menuItem(page, 'Person').focus();
      for (let line = 0; line < 3; line++) {
        await page.keyboard.press('ArrowDown');
      }
      await expect(menuItem(page, 'person:')).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await expect(secondLevel(page).getByRole('button', { name: /A known person/ })).toBeFocused();
    });

    it('writes the item with Enter, and closes with Escape before the bar is cleared', async ({ page }) => {
      await openMenu(page);

      await menuItem(page, 'Place').focus();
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

  // Lodewijk, 8 December: "point at an item" says nothing to a finger
  describe('with a finger', () => {
    it.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    it('says to tap an item, not to point at it', async ({ page }) => {
      await openMenu(page);

      await expect(detail(page)).toContainText('Tap an item to add it to your search');
      await expect(detail(page).getByText('Point at an item')).toBeHidden();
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

      // The second level is scrolled into view: the menu is half the screen high
      await menuItem(page, 'Ship').click();
      await expect(menuItem(page, 'voyage:')).toBeInViewport();
      // Escape closes the suggestions first, and the menu only after them
      await expect(suggestionList(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await searchField(page).press('ControlOrMeta+a');
      await page.keyboard.press('Backspace');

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

// What opens under the groups for a thing or a field that is clicked
function secondLevel(page: Page): Locator {
  return page.getByTestId('query-builder-second-level');
}

// The lines of the tree of values of a field, from the top
function tree(page: Page): Locator {
  return page.getByTestId('query-builder-tree');
}

function treeValue(page: Page, label: string): Locator {
  return tree(page).getByRole('button', { name: label, exact: true });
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
