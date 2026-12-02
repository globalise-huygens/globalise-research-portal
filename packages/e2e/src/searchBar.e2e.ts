import { expect, test as it, type Page } from '@playwright/test';
import {
  expectUrlParams, implicitOperators, pills, queryProblems, results, resultTitles, search, searchField,
} from './searchPage.ts';

const describe = it.describe;

const swaardecroon = '@{person|person%3APerson_26454|Hendrick%20Swaardecroon}';

const searchUrl = (query: string) => `/search?q=${encodeURIComponent(query)}`;

// The search bar of task 4: what a user sees and can do in it, by mouse and by keyboard.
describe('search bar', () => {
  it('gives words, operators, phrases, fields, wildcards and markers each their own look', async ({ page }) => {
    await page.goto(searchUrl(`peper OR "prins eugenius" person:adriaan slav* timmerman~1 ${swaardecroon}`));

    const parts = ['peper', 'OR', '"prins eugenius"', 'person', '*', '~1'];
    const looks = await Promise.all(parts.map((part) => lookOf(page, part)));

    expect(new Set(looks).size).toBe(parts.length);
    // A pill is no text at all, but a token
    await expect(pills(page)).toContainText('Hendrick Swaardecroon');
  });

  describe('pills', () => {
    it('shows a pill as one token with the icon of its type', async ({ page }) => {
      await page.goto(searchUrl(`@{ship|ship%3AShip_1|Zeelandia} ${swaardecroon} @{place|place%3AGLOB2_894|Batavia}`));

      await expect(pills(page)).toHaveCount(3);
      await expect(pills(page).locator('svg')).toHaveCount(3);
      const icons = await pills(page).locator('svg path').evaluateAll((paths) => paths.map((path) => path.getAttribute('d')));
      expect(new Set(icons).size).toBe(3);
    });

    it('removes a whole pill with Backspace', async ({ page }) => {
      await page.goto(searchUrl(`peper ${swaardecroon} nagelen`));
      await expect(pills(page)).toHaveCount(1);

      await moveLeftFromEnd(page, ' nagelen'.length);
      await page.keyboard.press('Backspace');

      await expect(pills(page)).toHaveCount(0);
      expect(await textOf(page)).toBe('peper  nagelen');
    });

    it('moves the cursor over a pill, never into it', async ({ page }) => {
      await page.goto(searchUrl(`peper ${swaardecroon} nagelen`));
      await expect(pills(page)).toHaveCount(1);

      await moveLeftFromEnd(page, ' nagelen'.length + 1);
      await page.keyboard.type('X');

      expect(await textOf(page)).toBe(`peper X${swaardecroon} nagelen`);
      await expect(pills(page)).toHaveCount(1);
    });

    it('shows the pills of a pasted query, and copies a pill as it is written', async ({ page }) => {
      await page.goto('/search');

      await paste(page, `peper ${swaardecroon}`);

      await expect(pills(page)).toContainText('Hendrick Swaardecroon');
      expect(await textOf(page)).toBe(`peper ${swaardecroon}`);
    });
  });

  describe('the default operator', () => {
    const query = 'peper nagelen (paard zadel)~5';

    it('shows a faint "and" between terms and "near" inside ( … )~N', async ({ page }) => {
      await page.goto(searchUrl(query));

      await expect(implicitOperators(page)).toHaveText(['and', 'and', 'near']);
    });

    it('keeps them out of the text: not selected, not copied, not deleted, not searched', async ({ page }) => {
      await page.goto(searchUrl(query));
      await expect(implicitOperators(page)).toHaveCount(3);

      await expect(implicitOperators(page).first()).toHaveCSS('user-select', 'none');
      expect(await textOf(page)).toBe(query);

      // Delete at the end of "peper" removes the space after it, not the "and"
      await moveLeftFromEnd(page, ' nagelen (paard zadel)~5'.length);
      await page.keyboard.press('Delete');
      expect(await textOf(page)).toBe('pepernagelen (paard zadel)~5');

      await page.keyboard.press('Enter');
      await expectUrlParams(page, { q: 'pepernagelen (paard zadel)~5' });
    });

    it('shows how a pill with two words is split', async ({ page }) => {
      await page.goto(searchUrl('person:jan pietersz'));

      // The "and" follows "jan": only "jan" belongs to the person field
      await expect(implicitOperators(page)).toHaveText(['and']);
      await expect(searchField(page)).toHaveText(/^person:jan\s*and\s*pietersz$/);
    });
  });

  describe('problems in the query', () => {
    it('shows an error under the bar, underlines it, and keeps the results of the search before', async ({ page }) => {
      await page.goto(searchUrl('peper'));
      await expect(results(page)).toHaveCount(10);
      const firstTitle = await resultTitles(page).first().innerText();

      await search(page, '(peper nagelen');

      await expect(queryProblems(page)).toContainText('This bracket is not closed.');
      await expect(searchField(page).locator('.cm-diagnostic-error')).toHaveText('(');
      await expectUrlParams(page, { q: 'peper' });
      await expect(results(page)).toHaveCount(10);
      await expect(resultTitles(page).first()).toHaveText(firstTitle);

      await searchField(page).press('End');
      await page.keyboard.type(')');
      await page.keyboard.press('Enter');

      await expectUrlParams(page, { q: '(peper nagelen)' });
      await expect(queryProblems(page)).toHaveCount(0);
      await expect(results(page)).toHaveCount(10);
    });

    it('shows an error when the typing stops, and removes it when it is fixed', async ({ page }) => {
      await page.goto('/search');

      await searchField(page).fill('"prins eug');
      await expect(queryProblems(page)).toContainText('This quote is not closed.');

      await page.keyboard.type('enius"');
      await expect(queryProblems(page)).toHaveCount(0);
    });

    it('holds back what the index can’t search, as it does what the parser can’t read', async ({ page }) => {
      await page.goto(searchUrl('peper'));
      await expect(results(page)).toHaveCount(10);

      await search(page, 'peper event:feest');

      await expect(queryProblems(page)).toContainText('“feest” is not an event type or an event category.');
      await expect(searchField(page).locator('.cm-diagnostic-error')).toHaveText('feest');
      await expectUrlParams(page, { q: 'peper' });
    });

    it('searches a query with a warning, and shows the warning', async ({ page }) => {
      await page.goto('/search');

      await search(page, 'Comp:s paard');

      await expectUrlParams(page, { q: 'Comp:s paard' });
      await expect(queryProblems(page).locator('[data-severity="warning"]')).toContainText('“Comp:” is not a field; searched as text.');
      await expect(searchField(page).locator('.cm-diagnostic-warning')).toHaveText('Comp');
    });
  });

  describe('searching and the history', () => {
    it('searches with Enter, writes the query to the url, and goes back to the query before', async ({ page }) => {
      await page.goto('/search');

      await search(page, 'paard');
      await expectUrlParams(page, { q: 'paard' });
      await expect(results(page)).toHaveCount(10);

      await search(page, 'zadel');
      await expectUrlParams(page, { q: 'zadel' });

      await page.goBack();
      await expectUrlParams(page, { q: 'paard' });
      await expect(searchField(page)).toHaveText('paard');
      await expect(results(page)).toHaveCount(10);

      await page.goForward();
      await expectUrlParams(page, { q: 'zadel' });
      await expect(searchField(page)).toHaveText('zadel');
    });

    it('undoes, redoes and clears with the buttons', async ({ page }) => {
      await page.goto('/search');
      await expect(button(page, 'Undo search edit')).toBeDisabled();

      await typeInTwoSteps(page, 'paard', 'en');

      await button(page, 'Undo search edit').click();
      await expect(searchField(page)).toHaveText('paard');

      await button(page, 'Redo search edit').click();
      await expect(searchField(page)).toHaveText('paarden');

      await button(page, 'Clear search').click();
      await expect(searchField(page)).toHaveText('');
      await expect(searchField(page)).toBeFocused();

      await button(page, 'Undo search edit').click();
      await expect(searchField(page)).toHaveText('paarden');
    });

    it('undoes, redoes and clears with the keyboard', async ({ page }) => {
      await page.goto('/search');

      await typeInTwoSteps(page, 'paard', 'en');

      await page.keyboard.press('ControlOrMeta+z');
      await expect(searchField(page)).toHaveText('paard');

      await page.keyboard.press('ControlOrMeta+Shift+z');
      await expect(searchField(page)).toHaveText('paarden');

      await page.keyboard.press('Escape');
      await expect(searchField(page)).toHaveText('');
    });
  });

  it('works with the keyboard only, and has a label for screen readers', async ({ page }) => {
    await page.goto('/search');
    await expect(results(page)).toHaveCount(10);
    const bar = page.getByRole('textbox', { name: 'Search the archives' });

    await bar.focus();
    await page.keyboard.type('paard');
    await page.keyboard.press('Tab');

    await expect(button(page, 'Search')).toBeFocused();
    await page.keyboard.press('Enter');
    await expectUrlParams(page, { q: 'paard' });

    await page.keyboard.press('Shift+Tab');
    await expect(bar).toBeFocused();
  });
});

function button(page: Page, name: string) {
  return page.getByTestId('search-field').getByRole('button', { name, exact: true });
}

// The colour and weight of a part of the query in the bar
function lookOf(page: Page, part: string): Promise<string> {
  return searchField(page).getByText(part, { exact: true }).evaluate((element) => {
    const { color, fontWeight } = getComputedStyle(element);
    return `${color} ${fontWeight}`;
  });
}

// The text of the bar as it is copied: without the faint operators, and with the pills as they are written
async function textOf(page: Page): Promise<string> {
  await searchField(page).press('ControlOrMeta+a');
  return searchField(page).evaluate((bar) => {
    const clipboardData = new DataTransfer();
    bar.dispatchEvent(new ClipboardEvent('copy', { clipboardData, bubbles: true, cancelable: true }));
    return clipboardData.getData('text/plain');
  });
}

async function paste(page: Page, text: string) {
  await searchField(page).focus();
  await searchField(page).evaluate((bar, pasted) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', pasted);
    bar.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  }, text);
}

async function moveLeftFromEnd(page: Page, steps: number) {
  await searchField(page).press('End');
  for (let step = 0; step < steps; step++) {
    await page.keyboard.press('ArrowLeft');
  }
}

// Two edits that are undone one at a time: the editor takes what is typed without a pause as one edit
async function typeInTwoSteps(page: Page, first: string, second: string) {
  await searchField(page).fill(first);
  await page.waitForTimeout(700);
  await page.keyboard.type(second);
  await expect(searchField(page)).toHaveText(first + second);
}
