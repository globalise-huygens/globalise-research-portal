import { expect, test as it, type Locator, type Page } from '@playwright/test';
import {
  expectUrlParams, pillCard, pills, pillWay, queryReading, results, searchField, textOf,
} from './searchPage.ts';

const describe = it.describe;

const toPill = (type: string, id: string, label: string) => `@{${[type, id, label].map(encodeURIComponent).join('|')}}`;
const swaardecroon = toPill('person', 'person:Person_26454', 'Hendrick Swaardecroon');
const batavia = toPill('place', 'place:GLOB2_894', 'Batavia');
const merchant = toPill('profession', 'thesaurus:d4a516a0-5299-45d8-a267-b7260e22d586', 'merchant (voc)');
// Longer than the bar is wide, on a phone and on a desktop
const longLabel = 'Military occupations and every other occupation of the Company that has a label which goes on and on for a line';
const longPill = toPill('profession', 'thesaurus:d4a516a0-5299-45d8-a267-b7260e22d586', longLabel);

const searchUrl = (query: string) => `/search?q=${encodeURIComponent(query)}`;

async function open(page: Page, query: string) {
  await page.goto(searchUrl(query));
  await expect(pills(page).first()).toBeVisible();
}

const isInBar = (page: Page) => searchField(page).evaluate((bar) => bar === document.activeElement);

// The cursor right after the pill of `peper <pill> nagelen`
async function moveBehindPill(page: Page) {
  await searchField(page).click();
  await searchField(page).press('End');
  for (const _ of ' nagelen') {
    await page.keyboard.press('ArrowLeft');
  }
}

// Task 11: the card of a pill that is clicked (glob-portal-infomodel#122, section 2.1, last point),
// and how a pill looks.
describe('card of a pill', () => {
  it('shows what a clicked pill refers to: its label, type, a line of detail and the link to its object card', async ({ page }) => {
    await open(page, `peper ${swaardecroon}`);

    await pills(page).first().click();

    await expect(pillCard(page)).toBeVisible();
    await expect(pillCard(page)).toHaveAccessibleName('Person: Hendrick Swaardecroon');
    await expect(page.getByTestId('pill-type')).toHaveText('Person');
    // The record of the pill, as the cards of records elsewhere in the portal show it
    const title = pillCard(page).getByRole('link', { name: 'Henricus Zwaardecroon', exact: true });
    await expect(title).toHaveAttribute('href', '/hdl:20.500.14722/person:Person_26454');
    await expect(pillCard(page).getByRole('link', { name: /in a full object card$/ })).toHaveAttribute('href', '/hdl:20.500.14722/person:Person_26454');
    await expect(pillCard(page).getByRole('term')).toHaveText(['Also called']);
    await expect(pillCard(page).getByRole('definition')).toContainText('Hendrick Swaardecroon');
  });

  it('opens under the bar, where the pill is', async ({ page }) => {
    await open(page, `peper ${swaardecroon} OR ${batavia}`);

    await pills(page).nth(1).click();

    await expect(page.getByTestId('pill-type')).toHaveText('Place');
    const bar = (await page.getByTestId('search-field').boundingBox())!;
    const pill = (await pills(page).nth(1).boundingBox())!;
    const card = (await pillCard(page).boundingBox())!;
    expect(card.y).toBeGreaterThanOrEqual(bar.y + bar.height);
    expect(card.y).toBeLessThan(bar.y + bar.height + 16);
    expect(Math.abs(card.x - pill.x)).toBeLessThan(8);
  });

  it('switches between this specific record and anything with its name, and back', async ({ page }) => {
    await open(page, `peper ${swaardecroon}`);
    await pills(page).first().click();

    await expect(pillWay(page, 'This person')).toBeChecked();
    await expect(page.getByTestId('pill-way')).toHaveText('Only this record, however it is written in a text.');

    await pillWay(page, 'Any person whose name contains “Hendrick Swaardecroon”').click();

    // The card stays, for the way back; the bar and the line under it have the text
    await expect(pillWay(page, /^Any person/)).toBeChecked();
    await expect(page.getByTestId('pill-way')).toHaveText('Every person with these words in the name, not only this one.');
    await expect(pills(page)).toHaveCount(0);
    await expect(searchField(page)).toContainText('person:"Hendrick Swaardecroon"');
    await expect(queryReading(page)).toHaveText('Documents with “peper” and “Hendrick Swaardecroon” (as a person)');

    await pillWay(page, 'This person').click();

    await expect(pillWay(page, 'This person')).toBeChecked();
    await expect(pills(page)).toHaveText(['Hendrick Swaardecroon✕']);
    await expect(queryReading(page)).toHaveText('Documents with “peper” and the person “Hendrick Swaardecroon”');
    await page.keyboard.press('Escape');
    expect(await textOf(page)).toBe(`peper ${swaardecroon}`);
  });

  it('searches what the card wrote with Enter, not before', async ({ page }) => {
    const query = `peper ${batavia}`;
    await open(page, query);
    await expect(results(page)).toHaveCount(10);
    await pills(page).first().click();

    await pillWay(page, 'Any place whose name contains “Batavia”').click();
    await page.keyboard.press('Escape');

    await expect(pillCard(page)).toBeHidden();
    await expectUrlParams(page, { q: query });
    // The bar has the focus again
    await page.keyboard.press('Enter');
    await expectUrlParams(page, { q: 'peper place:Batavia' });
    await expect(results(page)).toHaveCount(10);
  });

  it('takes a switch back in one step with undo', async ({ page }) => {
    await open(page, `peper ${batavia}`);
    await pills(page).first().click();
    await pillWay(page, /^Any place/).click();
    await page.keyboard.press('Escape');
    expect(await textOf(page)).toBe('peper place:Batavia');

    await page.keyboard.press('ControlOrMeta+z');

    expect(await textOf(page)).toBe(`peper ${batavia}`);
    await expect(pills(page)).toHaveCount(1);
  });

  it('removes the pill, and gives the bar the focus', async ({ page }) => {
    await open(page, `peper ${swaardecroon} OR ${batavia}`);
    await pills(page).nth(1).click();

    await pillCard(page).getByRole('button', { name: 'Remove from the search' }).click();

    await expect(pillCard(page)).toBeHidden();
    await expect(pills(page)).toHaveText(['Hendrick Swaardecroon✕']);
    await expect.poll(() => isInBar(page)).toBe(true);
    expect(await textOf(page)).toBe(`peper ${swaardecroon} OR `);
  });

  it('closes with Escape and with a click next to it, and leaves the query as it is', async ({ page }) => {
    const query = `peper ${swaardecroon}`;
    await open(page, query);

    await pills(page).first().click();
    await expect(pillCard(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(pillCard(page)).toBeHidden();

    await pills(page).first().click();
    await expect(pillCard(page)).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(pillCard(page)).toBeHidden();

    // A card that was only looked at does not put the cursor in the bar: no keyboard on a phone
    await page.waitForTimeout(200);
    expect(await isInBar(page)).toBe(false);
    expect(await textOf(page)).toBe(query);
    await expectUrlParams(page, { q: query });
  });

  it('gives the focus back to the bar when the card was opened from the bar', async ({ page }) => {
    await open(page, `peper ${swaardecroon}`);
    await searchField(page).click();

    await pills(page).first().click();
    await expect(pillCard(page)).toBeVisible();
    await page.keyboard.press('Escape');

    await expect(pillCard(page)).toBeHidden();
    await expect.poll(() => isInBar(page)).toBe(true);
  });

  it('keeps the text apart from a word that the pill touched, and gives the query back as it was', async ({ page }) => {
    const query = `peper${batavia}nagelen`;
    await open(page, query);
    await pills(page).first().click();

    await pillWay(page, /^Any place/).click();

    await expect(queryReading(page)).toHaveText('Documents with “peper”, “Batavia” (as a place) and “nagelen”');
    await pillWay(page, 'This place').click();
    await expect(pills(page)).toHaveCount(1);
    await pillWay(page, /^Any place/).click();
    await page.keyboard.press('Escape');
    expect(await textOf(page)).toBe('peper place:Batavia nagelen');

    await page.keyboard.press('ControlOrMeta+z');
    expect(await textOf(page)).toBe(query);
  });

  it('only removes a pill that is the value of a field', async ({ page }) => {
    await open(page, `title:${batavia}`);

    await pills(page).first().click();

    await expect(page.getByTestId('pill-type')).toHaveText('Place');
    await expect(pillCard(page).getByRole('radio')).toHaveCount(0);
    await pillCard(page).getByRole('button', { name: 'Remove from the search' }).click();
    expect(await textOf(page)).toBe('title:');
  });

  it('works by keyboard: Alt+↓ next to a pill opens its card, the arrows switch, Escape goes back to the bar', async ({ page }) => {
    await open(page, `peper ${swaardecroon} nagelen`);
    await moveBehindPill(page);

    await page.keyboard.press('Alt+ArrowDown');

    await expect(pillCard(page)).toBeVisible();
    await expect(pillCard(page)).toBeFocused();
    // Once the record is read: its title, the link to the object card, the two ways as one stop, and remove
    await expect(pillCard(page).getByRole('link', { name: /in a full object card$/ })).toBeVisible();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(pillWay(page, 'This person')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Space');
    await expect(pillWay(page, /^Any person/)).toBeChecked();
    await page.keyboard.press('Tab');
    await expect(pillCard(page).getByRole('button', { name: 'Remove from the search' })).toBeFocused();

    await page.keyboard.press('Escape');

    await expect(pillCard(page)).toBeHidden();
    await expect.poll(() => isInBar(page)).toBe(true);
    // The cursor is behind what the card wrote
    await page.keyboard.type('X');
    expect(await textOf(page)).toBe('peper person:"Hendrick Swaardecroon"X nagelen');
  });

  it('opens the card of the pill before the cursor, or else of the one after it', async ({ page }) => {
    await open(page, `${swaardecroon}${batavia}`);
    await searchField(page).click();

    await searchField(page).press('Home');
    await page.keyboard.press('Alt+ArrowDown');
    await expect(page.getByTestId('pill-type')).toHaveText('Person');
    await page.keyboard.press('Escape');

    await searchField(page).press('End');
    await page.keyboard.press('Alt+ArrowDown');
    await expect(page.getByTestId('pill-type')).toHaveText('Place');
    await page.keyboard.press('Escape');

    // Between the two: the one before the cursor
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Alt+ArrowDown');
    await expect(page.getByTestId('pill-type')).toHaveText('Person');
  });

  it('does nothing with Alt+↓ where no pill is', async ({ page }) => {
    await open(page, `peper ${swaardecroon} nagelen`);
    await searchField(page).click();
    await searchField(page).press('End');

    await page.keyboard.press('Alt+ArrowDown');
    await page.keyboard.type('X');

    await expect(pillCard(page)).toBeHidden();
    expect(await textOf(page)).toBe(`peper ${swaardecroon} nagelenX`);
  });

  it('shows a concept with its definition and where it sits, as links without a card of their own', async ({ page }) => {
    await open(page, merchant);

    await pills(page).first().click();

    await expect(page.getByTestId('pill-type')).toHaveText('Occupation');
    await expect(pillCard(page).getByRole('term')).toHaveText(['Definition', 'Scheme', 'Broader']);
    const broader = pillCard(page).getByRole('link', { name: 'merchant', exact: true });
    await expect(broader).toHaveAttribute('href', /^\/hdl:20\.500\.14722\/thesaurus:/);
    // The card takes every click while it is open: a second card could not be used
    await broader.hover();
    await page.waitForTimeout(600);
    await expect(page.getByRole('dialog')).toHaveCount(1);

    await expect(page.getByTestId('pill-way')).toHaveText('This concept, and every concept below it.');
    await pillWay(page, 'Any occupation whose name contains “merchant (voc)”').click();
    await page.keyboard.press('Escape');
    expect(await textOf(page)).toBe('profession:"merchant (voc)"');
  });

  it('shows the record of a concept that a filter wrote in the bar, by its id alone', async ({ page }) => {
    await open(page, toPill('profession', 'd4a516a0-5299-45d8-a267-b7260e22d586', 'merchant (voc)'));

    await pills(page).first().click();

    await expect(pillCard(page).getByRole('link', { name: 'merchant (voc)', exact: true }))
      .toHaveAttribute('href', '/hdl:20.500.14722/thesaurus:d4a516a0-5299-45d8-a267-b7260e22d586');
    await expect(pillCard(page).getByRole('term')).toHaveText(['Definition', 'Scheme', 'Broader']);
  });

  it('shows a pill without a record by its label, with the same buttons', async ({ page }) => {
    await open(page, toPill('archive', 'a|b|c', 'Deel II Kamer Zeeland'));

    await pills(page).first().click();

    await expect(page.getByTestId('pill-type')).toHaveText('Archive');
    await expect(pillCard(page)).toContainText('Deel II Kamer Zeeland');
    await expect(pillCard(page).getByRole('link')).toHaveCount(0);
    await pillWay(page, 'Any archive whose name contains “Deel II Kamer Zeeland”').click();
    await page.keyboard.press('Escape');
    expect(await textOf(page)).toBe('archive:"Deel II Kamer Zeeland"');
  });

  it('says so when the record of a pill can’t be read, and still switches and removes', async ({ page }) => {
    await open(page, toPill('person', 'person:Person_0', 'Nobody'));

    await pills(page).first().click();

    await expect(pillCard(page)).toContainText('The details could not be loaded.');
    await expect(pillWay(page, 'Any person whose name contains “Nobody”')).toBeVisible();
    await pillCard(page).getByRole('button', { name: 'Remove from the search' }).click();
    expect(await textOf(page)).toBe('');
  });

  it('only removes a pill of a field that the search does not know', async ({ page }) => {
    await open(page, toPill('region', 'x', 'Somewhere'));

    await pills(page).first().click();

    await expect(page.getByTestId('pill-type')).toHaveText('region');
    await expect(pillCard(page).getByRole('radio')).toHaveCount(0);
    await expect(pillCard(page).getByRole('button', { name: 'Remove from the search' })).toBeVisible();
  });

  it('closes when the query of the page changes: the back button', async ({ page }) => {
    await page.goto(searchUrl('peper'));
    await expect(results(page)).toHaveCount(10);
    await searchField(page).fill(`peper ${batavia}`);
    await searchField(page).press('Enter');
    await expectUrlParams(page, { q: `peper ${batavia}` });
    await pills(page).first().click();
    await expect(pillCard(page)).toBeVisible();

    await page.goBack();

    await expectUrlParams(page, { q: 'peper' });
    await expect(pillCard(page)).toBeHidden();
    expect(await textOf(page)).toBe('peper');
  });

  it('removes one pill with its cross, without a card, also of two pills that touch', async ({ page }) => {
    await open(page, `${swaardecroon}${batavia}`);

    await pills(page).nth(1).locator('.cm-entity-cross').click();

    await expect(pillCard(page)).toBeHidden();
    // The bar has the focus, as after a click in it: Enter searches without the pill
    expect(await isInBar(page)).toBe(true);
    await page.keyboard.press('Enter');
    await expectUrlParams(page, { q: swaardecroon });
  });

  it('fits on the screen of a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await open(page, `peper nagelen foelie ${swaardecroon}`);

    await pills(page).first().click();

    const card = (await pillCard(page).boundingBox())!;
    expect(card.x).toBeGreaterThanOrEqual(0);
    expect(card.x + card.width).toBeLessThanOrEqual(390);
    await pillWay(page, /^Any person/).click();
    await expect(pillWay(page, /^Any person/)).toBeChecked();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});

describe('look of a pill', () => {
  const styleOf = (part: Locator, property: string) => part.evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property);

  it('has the letters of the text around it: the same size and weight', async ({ page }) => {
    await open(page, `peper ${swaardecroon}`);
    const word = searchField(page).getByText('peper', { exact: true });
    const label = pills(page).locator('.cm-entity-label');

    for (const property of ['font-size', 'font-weight', 'font-family']) {
      expect(await styleOf(label, property), property).toBe(await styleOf(word, property));
    }
  });

  it('is as wide as what is in it: the icon, the label and the cross', async ({ page }) => {
    await open(page, `peper ${swaardecroon} OR ${batavia}`);

    for (const pill of await pills(page).all()) {
      const widths = await pill.evaluate((element) => ({
        pill: element.getBoundingClientRect().width,
        parts: [...element.children].reduce((sum, part) => sum + part.getBoundingClientRect().width, 0),
        // Nothing of the label is cut off
        cutOff: element.querySelector('.cm-entity-label')!.scrollWidth - element.querySelector('.cm-entity-label')!.clientWidth,
      }));
      expect(widths.cutOff).toBe(0);
      // The parts, with a few pixels between and around them
      expect(widths.pill - widths.parts).toBeGreaterThanOrEqual(0);
      expect(widths.pill - widths.parts).toBeLessThan(20);
    }
  });

  for (const [screen, width] of [['a desktop', 1280], ['a phone', 390]] as const) {
    it(`keeps a pill with a long label on one line, within the bar, on ${screen}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await open(page, `${longPill} peper ${swaardecroon}`);
      const pill = pills(page).first();

      const lineHeight = Number.parseFloat(await styleOf(searchField(page), 'line-height'));
      const box = (await pill.boundingBox())!;
      const line = (await searchField(page).locator('.cm-line').boundingBox())!;
      expect(box.height).toBeLessThanOrEqual(lineHeight);
      expect(box.x).toBeGreaterThanOrEqual(line.x);
      expect(box.x + box.width).toBeLessThanOrEqual(line.x + line.width);
      // The pill is the first of its line, and no line before it is left empty
      expect(box.y - line.y).toBeLessThan(lineHeight / 2);

      // What does not fit is cut off with "…"; the whole label is on the pill for a pointer, and in its card
      const label = pill.locator('.cm-entity-label');
      expect(await styleOf(label, 'text-overflow')).toBe('ellipsis');
      expect(await label.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
      await expect(pill).toHaveAttribute('title', `profession: ${longLabel}`);
      await expect(pill.locator('.cm-entity-cross')).toBeVisible();

      // The bar is no wider for it
      expect(await searchField(page).evaluate((bar) => bar.scrollWidth - bar.clientWidth)).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    });
  }

  it('never breaks the label of a pill over two lines', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await open(page, `peper nagelen foelie ${swaardecroon} ${batavia} ${merchant}`);

    const lineHeight = Number.parseFloat(await styleOf(searchField(page), 'line-height'));
    await expect(pills(page)).toHaveCount(3);
    for (const pill of await pills(page).all()) {
      expect((await pill.boundingBox())!.height).toBeLessThanOrEqual(lineHeight);
      expect(await styleOf(pill, 'white-space')).toBe('nowrap');
    }
  });

  it('shows that a pill can be clicked', async ({ page }) => {
    await open(page, swaardecroon);

    expect(await styleOf(pills(page).first(), 'cursor')).toBe('pointer');
  });
});
