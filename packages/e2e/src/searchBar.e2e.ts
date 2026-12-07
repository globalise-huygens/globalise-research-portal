import { expect, test as it, type Page } from '@playwright/test';
import {
  expectUrlParams, implicitOperators, pills, queryProblems, results, resultTitles, search, searchField, textOf,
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

    it('keeps the bar as high with a pill as without', async ({ page }) => {
      await page.goto(searchUrl('peper'));
      const height = async () => (await page.getByTestId('search-field').boundingBox())?.height;
      const withoutPill = await height();

      await page.goto(searchUrl(`peper ${swaardecroon}`));
      await expect(pills(page)).toHaveCount(1);

      expect(await height()).toBe(withoutPill);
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

    it('shows an "and" between terms and "near" inside ( … )~N', async ({ page }) => {
      await page.goto(searchUrl(query));

      await expect(implicitOperators(page)).toHaveText(['and', 'and', 'near'], { useInnerText: false });
    });

    // The design colleague, 7 December: styled as OR and the other operators that are typed
    it('shows them as the operators that are typed: in capitals, bold, and in their colour', async ({ page }) => {
      await page.goto(searchUrl(`${query} OR ezel`));
      const typed = searchField(page).getByText('OR', { exact: true });
      const implicit = implicitOperators(page).first();

      await expect(implicit).toHaveCSS('text-transform', 'uppercase');
      for (const property of ['color', 'font-weight', 'font-style', 'font-size']) {
        await expect(implicit, property).toHaveCSS(property, await typed.evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property));
      }
    });

    it('keeps them out of the text: not selected, not copied, not deleted, not searched', async ({ page }) => {
      await page.goto(searchUrl(query));
      await expect(implicitOperators(page)).toHaveCount(3);

      await expect(implicitOperators(page).first()).toHaveCSS('user-select', 'none');
      expect(await textOf(page)).toBe(query);
      // textOf selected everything: the selection of the browser has the query without the faint words
      expect(await page.evaluate(() => getSelection()?.toString())).toBe(query);

      // Delete at the end of "peper" removes the space after it, not the "and"
      await moveLeftFromEnd(page, ' nagelen (paard zadel)~5'.length);
      await page.keyboard.press('Delete');
      expect(await textOf(page)).toBe('pepernagelen (paard zadel)~5');

      await page.keyboard.press('Enter');
      await expectUrlParams(page, { q: 'pepernagelen (paard zadel)~5' });
    });

    it('puts the faint word after a comma that is skipped, not before it', async ({ page }) => {
      await page.goto(searchUrl('peper, nagelen'));

      await expect(searchField(page)).toHaveText(/^peper,\s*and\s*nagelen$/);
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

      // Not while typing: three keys, each within the pause, and no message yet
      await searchField(page).pressSequentially('"pr', { delay: 100 });
      expect(await queryProblems(page).count()).toBe(0);

      await page.keyboard.type('ins eug');
      await expect(queryProblems(page)).toContainText('This quote is not closed.');

      await page.keyboard.type('enius"');
      await expect(queryProblems(page)).toHaveCount(0);
    });

    it('keeps an error in view while the text it quotes is changed', async ({ page }) => {
      await page.goto('/search');
      await search(page, 'event:feest');
      await expect(queryProblems(page)).toContainText('“feest” is not an event type or an event category.');

      await page.keyboard.type('e');

      // At once, not after the pause of the typing
      expect(await queryProblems(page).innerText()).toContain('“feeste” is not an event type or an event category.');
    });

    it('reads the problems to a screen reader as the description of the bar', async ({ page }) => {
      await page.goto('/search');

      await search(page, '(peper');

      await expect(page.getByRole('alert').filter({ has: queryProblems(page) })).toContainText('This bracket is not closed.');
      await expect(searchField(page)).toHaveAccessibleDescription(/This bracket is not closed\./);
    });

    it('has no problems with a correct query that is too long to read in one go', async ({ page }) => {
      // The words are not searched: this is about what the bar says
      await page.route('https://kweepeer.globalise.nl/**', (route) => route.abort());
      await page.route('**/_serverFn/**', (route) => route.abort());
      const words = Array.from({ length: 400 }, (_, index) => `woord${index}`);

      await page.goto(searchUrl(`(${words.join(' OR ')}) peper`));

      await expect(searchField(page)).toContainText('woord399');
      await page.waitForTimeout(1500);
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

    it('keeps what is typed right after Enter, also after a space at the end', async ({ page }) => {
      await page.goto(searchUrl('paard'));
      await expect(results(page)).toHaveCount(10);

      await searchField(page).fill('peper ');
      await page.keyboard.press('Enter');
      await page.keyboard.type('nagelen');
      await expectUrlParams(page, { q: 'peper' });
      await expect(results(page)).toHaveCount(10);

      expect(await textOf(page)).toBe('peper nagelen');
    });

    it('goes back to a query with a line break from the address without failing', async ({ page }) => {
      await page.goto('/search?q=paard%0D%0Azadel');
      await search(page, 'peper');
      await expectUrlParams(page, { q: 'peper' });

      await page.goBack();

      await expect(searchField(page)).toContainText('zadel');
      await expect(page.getByText('Something went wrong')).toHaveCount(0);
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

    it('clears with one Escape right after typing, while suggestions are still looked up', async ({ page }) => {
      await page.goto('/search');

      await searchField(page).pressSequentially('swaard');
      await page.keyboard.press('Escape');

      // If the key did nothing the text would stay, however long the test waits
      await expect(searchField(page)).toHaveText('');
    });

    it('has the buttons in one menu on a narrow screen', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 760 });
      await page.goto(searchUrl('paard'));
      await expect(searchField(page)).toHaveText('paard');

      await page.getByRole('button', { name: 'Search actions' }).click();
      await page.getByRole('menuitem', { name: 'Clear search' }).click();
      await expect(searchField(page)).toHaveText('');

      await page.getByRole('button', { name: 'Search actions' }).click();
      await page.getByRole('menuitem', { name: 'Undo search edit' }).click();
      await expect(searchField(page)).toHaveText('paard');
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
