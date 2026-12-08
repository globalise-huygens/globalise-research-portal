import { describe, expect, it } from 'vitest';
import { maxSnippets, shownSnippets } from '../indices/documents/snippets';
import { isOfInventory, type OpenedResult, parseOpenedResult } from './openedResult';

const search = '/search?q=rijst&page=2';
const document = 'NL-HaNA_1.04.02_4006_0800-0878';
const stored = (opened: unknown) => JSON.stringify(opened);

describe(parseOpenedResult.name, () => {
  it('reads a document that was opened by its title', () => {
    expect(parseOpenedResult(stored({ search, document }))).toEqual({ search, document });
  });

  it('reads a document that was opened by one of its snippets', () => {
    const snippet = { index: 12, listed: 21 };

    expect(parseOpenedResult(stored({ search, document, snippet }))).toEqual({ search, document, snippet });
  });

  it('has nothing when nothing was stored', () => {
    expect(parseOpenedResult(null)).toBeUndefined();
  });

  it.each([
    ['a text that is not json', '{"search":'],
    ['another value', stored('rijst')],
    ['a result without its search', stored({ document })],
    ['a result without its document', stored({ search })],
  ])('has nothing for %s', (_, text) => {
    expect(parseOpenedResult(text)).toBeUndefined();
  });

  it.each([
    ['a place that is not a number', { index: '2', listed: 3 }],
    ['a place before the first', { index: -1, listed: 3 }],
    ['a place after the last that was listed', { index: 3, listed: 3 }],
    ['no number of listed snippets', { index: 0 }],
  ])('opens the document itself for a snippet with %s', (_, snippet) => {
    expect(parseOpenedResult(stored({ search, document, snippet }))).toEqual({ search, document });
  });

  it('lists no more snippets than a document can list', () => {
    const snippet = { index: 5, listed: maxSnippets * 10 };

    expect(parseOpenedResult(stored({ search, document, snippet }))?.snippet).toEqual({ index: 5, listed: maxSnippets });
  });

  it('lists at least the snippets that every document shows', () => {
    const snippet = { index: 0, listed: 1 };

    expect(parseOpenedResult(stored({ search, document, snippet }))?.snippet).toEqual({ index: 0, listed: shownSnippets });
  });
});

describe(isOfInventory.name, () => {
  const opened: OpenedResult = { search, document };

  it('is of the inventory number in the name of the document', () => {
    expect(isOfInventory(opened, '4006')).toBe(true);
  });

  it('is not of another inventory number', () => {
    expect(isOfInventory(opened, '400')).toBe(false);
  });

  it('is of no inventory number when the name is not that of a document', () => {
    expect(isOfInventory({ search, document: 'rijst' }, '4006')).toBe(false);
  });
});
