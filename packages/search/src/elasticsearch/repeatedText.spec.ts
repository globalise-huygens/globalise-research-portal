import { describe, expect, it } from 'vitest';
import { createCanvasId } from '@globalise/common/uri';
import type { TextRangeMapping } from './calculateHtrOffsets';
import { endsWithLines, findCopyAtEnd, findRepeats, findRepeatsWithin, fitLines, skipRepeats, withoutRepeats } from './repeatedText';

// As the index and the inventory text have them (inventory 3025, scan 260 and 453)
const text = 'de rheede wederom aan te doen, soo tot behoud van \'s Comp„s dierbaren bodem, ende daar op zijnde zielen';
const indexText = 'de rheede wederom aan te doen, soo tot behoud van \'s CompComp„ss dierbaren bodem, ende daar op zijnde zielen';

const repeatedParts = (index: string, document: string) => findRepeats(index, document)?.map(({ start, end }) => index.slice(start, end));

describe(findRepeats.name, () => {
  it('finds nothing in a text that the index has as it is', () => {
    expect(findRepeats(text, text)).toEqual([]);
  });

  it('finds the text that the index has twice, also two repeats that follow closely', () => {
    expect(repeatedParts(indexText, text)).toEqual(['Comp', 's']);
  });

  it('finds a repeat of more words', () => {
    const index = 'daer de weduwe en boedelhoudsterboedelhoudster van den overledenen';
    const document = 'daer de weduwe en boedelhoudster van den overledenen';

    expect(repeatedParts(index, document)).toEqual(['boedelhoudster']);
  });

  it('steps over text of another part of the page, which the document does not have there', () => {
    const [start, end] = [text.slice(0, 18), text.slice(18)];
    const margin = 'Aan den Edelen heer gouverneur generaal en de raden van India tot Batavia. ';

    expect(repeatedParts(indexText, `${start}${margin}${end}`)).toEqual(['Comp', 's']);
  });

  it('reads on over a character that differs', () => {
    expect(findRepeats('den 11„e September 1759', 'den 11=e September 1759')).toEqual([]);
  });

  it('takes a character that differs for no repeat, also when the text has it again further on', () => {
    // "=e" is in the index again after "11„e": that is no end of a repeat
    expect(findRepeats('den 11„e September 1759 en den 12=e daar aan', 'den 11=e September 1759 en den 12=e daar aan')).toEqual([]);
  });

  it('skips a long piece that the index has and the document lacks, when the text goes on alike after it', () => {
    const cells = '- - 49977. - 49642. 335 – 20. '.repeat(10);
    const index = `noten musschaten ${cells}garioffel nagelen en peper swarte geharpte`;

    expect(repeatedParts(index, 'noten musschaten garioffel nagelen en peper swarte geharpte')).toEqual([cells]);
  });

  it('reads a text that goes on after the index ends', () => {
    expect(repeatedParts(indexText, `${text} en van de volgende brief`)).toEqual(['Comp', 's']);
  });

  it('has no answer for another text', () => {
    const other = 'Register der papieren de welcke op heden door den oppercoopman zijn overgelevert '.repeat(20);

    expect(findRepeats(indexText.repeat(20), other)).toBeUndefined();
  });
});

describe(findRepeatsWithin.name, () => {
  const before = 'Eerste Deel Brieven van Sumatras West Cust. ';
  const after = ' Register der Papieren';

  it('finds the text of a document in the text of its inventory number', () => {
    const repeats = findRepeatsWithin(indexText, `${before}${text}${after}`);

    expect(repeats?.map(({ start, end }) => indexText.slice(start, end))).toEqual(['Comp', 's']);
  });

  it('takes the end of a line in the one for the space in the other', () => {
    const lines = indexText.replace('aan te doen, ', 'aan te doen,\n').replace('bodem, ', 'bodem,\n');

    expect(findRepeatsWithin(`\n${lines}`, `${before.trim()}\n${text}${after}`)).toHaveLength(2);
  });

  it('goes on to the next place that starts as the document does, when the text there is another', () => {
    const sameStart = `${text.slice(0, 40)} ${'en een geheel andere brief van dezelfde schrijver '.repeat(4)}`;

    expect(findRepeatsWithin(indexText, `${sameStart}${text}${after}`)).toHaveLength(2);
  });

  it('goes on to the next place when the repeats of a place are not right', () => {
    const header = 'Van Macassar onder dato 17 maij 1737 ';
    const tried: number[] = [];
    const isRight = (repeats: unknown[]) => tried.push(repeats.length) === 2;

    const repeats = findRepeatsWithin(`${header}${indexText}`, `${header}${text} ${header}${text}${after}`, isRight);

    expect(tried).toEqual([2, 2]);
    expect(repeats).toHaveLength(2);
  });

  it('has no answer for a document that starts with a repeat: its start is not in the inventory number', () => {
    const repeatAtStart = `CompComp„s ${indexText}`;

    expect(findRepeatsWithin(repeatAtStart, `${before}Comp„s ${text}${after}`)).toBeUndefined();
  });

  it('has no answer when the inventory number does not have the text', () => {
    expect(findRepeatsWithin(indexText, `${before}${after}`)).toBeUndefined();
  });
});

describe(withoutRepeats.name, () => {
  it('gives the text of the document', () => {
    expect(withoutRepeats(indexText, findRepeats(indexText, text)!)).toBe(text);
  });
});

describe(fitLines.name, () => {
  const canvasId = createCanvasId({ inventory: '3025', page: '0260' });
  // The lines of the text, as the offset database has them: with a space between two lines
  const lines: TextRangeMapping[] = [];
  for (const line of ['de rheede wederom aan te doen,', 'soo tot behoud van \'s Comp„s', 'dierbaren bodem, ende daar op', 'zijnde zielen']) {
    const normalizedFrom = text.indexOf(line);
    lines.push({ normalizedFrom, normalizedTo: normalizedFrom + line.length, canvasId, htrPageOffset: 0 });
  }

  it('is whole for the text that the lines are counted in', () => {
    expect(fitLines(text, lines)).toBe(1);
  });

  it('is less for a text with repeats: the lines after a repeat end inside a word', () => {
    expect(fitLines(indexText, lines)).toBeCloseTo(1 / 3);
  });

  it('is whole again without the repeats', () => {
    expect(fitLines(withoutRepeats(indexText, findRepeats(indexText, text)!), lines)).toBe(1);
  });

  it('is whole without lines to go by', () => {
    expect(fitLines(indexText, [])).toBe(1);
    expect(fitLines(indexText, lines.slice(0, 1))).toBe(1);
  });
});

describe(skipRepeats.name, () => {
  const toTextRange = skipRepeats(indexText, findRepeats(indexText, text)!);
  // A word of the index, as a part of the text of the document
  const inDocument = (word: string, from = 0) => {
    const start = indexText.indexOf(word, from);
    const range = toTextRange({ start, end: start + word.length });
    return text.slice(range.start, range.end);
  };

  it('keeps a part before the first repeat', () => {
    const start = indexText.indexOf('behoud');

    expect(toTextRange({ start, end: start + 6 })).toEqual({ start, end: start + 6 });
  });

  it('moves a part after the repeats back by their length', () => {
    expect(inDocument('dierbaren')).toBe('dierbaren');
    expect(inDocument('zielen')).toBe('zielen');
  });

  it('gives a hit on the first of two annotations that overlap its own text', () => {
    expect(inDocument('Comp')).toBe('Comp');
  });

  it('gives a hit on the second of them, which starts with the repeat, all of its text', () => {
    // "Comp„s" of "CompComp„ss": the annotation of the organisation
    expect(inDocument('Comp„s', indexText.indexOf('Comp') + 1)).toBe('Comp„s');
  });

  it('gives a hit that is a repeat the text that it repeats', () => {
    // The second "s" of "Comp„ss"
    const start = indexText.indexOf('„ss') + 2;
    const range = toTextRange({ start, end: start + 1 });

    expect(range).toEqual({ start: text.indexOf('„s') + 1, end: text.indexOf('„s') + 2 });
  });

  it('has an empty part for text that the document does not have', () => {
    const cells = '- - 49977. - 49642. 335 – 20. '.repeat(10);
    const index = `noten musschaten ${cells}garioffel nagelen en peper swarte geharpte`;
    const repeats = findRepeats(index, index.replace(cells, ''))!;
    const start = index.indexOf('49642');

    const { start: from, end: to } = skipRepeats(index, repeats)({ start, end: start + 5 });

    expect(to - from).toBe(0);
  });

  it('gives a hit inside a copy the place of the text that it repeats', () => {
    const ending = 'ende daar op zijnde zielen. ';
    const index = `${text}. ${ending}`;
    const copy = findCopyAtEnd(index, text.length + 1)!;
    const start = index.lastIndexOf('zijnde');

    const range = skipRepeats(index, [copy])({ start, end: start + 6 });

    expect(range).toEqual({ start: text.indexOf('zijnde'), end: text.indexOf('zijnde') + 6 });
  });

  it('keeps every part of a text without repeats', () => {
    expect(skipRepeats(text, [])({ start: 42, end: 48 })).toEqual({ start: 42, end: 48 });
  });
});

describe(findCopyAtEnd.name, () => {
  const document = 'In\'t Casteel de goede Hoop 17 Feb„y 1735. Caij e Jan Almees aan de Edele groot Agtb. ';
  const lastPart = 'Heeren Bewindhebberen ter Praesidiale Camer Amsterdam. ';

  it('finds the last part of a document that the index has twice', () => {
    const index = `${document}${lastPart}${lastPart}`;

    const copy = findCopyAtEnd(index, document.length + lastPart.length - 1)!;

    expect(index.slice(copy.start, copy.end)).toBe(` ${lastPart.trimEnd()}`);
    expect(index.slice(0, copy.start)).toBe(`${document}${lastPart.trimEnd()}`);
  });

  it('finds nothing in a text that ends once', () => {
    expect(findCopyAtEnd(`${document}${lastPart}`, document.length + lastPart.length - 1)).toBeUndefined();
    expect(findCopyAtEnd('', 0)).toBeUndefined();
    expect(findCopyAtEnd('kort. kort.', 5)).toBeUndefined();
  });

  it('leaves a text that the offset database has lines for: the document has it twice itself', () => {
    const index = `${document}${lastPart}${lastPart}`;

    expect(findCopyAtEnd(index, index.length - 1)).toBeUndefined();
  });

  it('finds a copy that has the last words of the document after it', () => {
    const index = `${document}${lastPart}${lastPart}welke kleenigheden eenelijk dienen tot teeken`;

    const copy = findCopyAtEnd(index, index.length - lastPart.length)!;

    expect(index.slice(copy.start, copy.end)).toBe(lastPart);
    expect(index.slice(copy.start - lastPart.length, copy.start)).toBe(lastPart);
  });

  it('takes the longest copy that the offset database has no lines for', () => {
    const index = `${document}${lastPart}${lastPart}${lastPart}${lastPart}`;

    // The lines end after the second of the four: the document has the part twice
    const copy = findCopyAtEnd(index, document.length + 2 * lastPart.length - 1)!;

    expect(copy.end - copy.start).toBe(2 * lastPart.length);
  });
});

describe(endsWithLines.name, () => {
  it('says whether a text has more than a few characters after the last line', () => {
    expect(endsWithLines('a'.repeat(100), 99)).toBe(true);
    expect(endsWithLines(`${'a'.repeat(100)}   `, 90)).toBe(true);
    expect(endsWithLines('a'.repeat(200), 99)).toBe(false);
  });
});
