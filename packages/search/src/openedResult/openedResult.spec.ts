import { describe, expect, it } from 'vitest';
import { maxSnippets, shownSnippets } from '../indices/documents/snippets';
import { parseOpenedResult } from './openedResult';

const search = '/search?q=rijst&page=2';
const result = 'NL-HaNA_1.04.02_4006_0800-0878';
const record = 'https://id.globalise.nl/hdl:20.500.14722/person:Person_198311';
const stored = (opened: unknown) => JSON.stringify(opened);

describe(parseOpenedResult.name, () => {
  it('reads a document that was opened by its title', () => {
    expect(parseOpenedResult(stored({ search, result }))).toEqual({ search, result });
  });

  it('reads a record that was opened', () => {
    expect(parseOpenedResult(stored({ search, result: record }))).toEqual({ search, result: record });
  });

  it('reads a document that was opened by one of its snippets', () => {
    const snippet = { index: 12, listed: 21 };

    expect(parseOpenedResult(stored({ search, result, snippet }))).toEqual({ search, result, snippet });
  });

  it('has nothing when nothing was stored', () => {
    expect(parseOpenedResult(null)).toBeUndefined();
  });

  it.each([
    ['a text that is not json', '{"search":'],
    ['another value', stored('rijst')],
    ['a result without its search', stored({ result })],
    ['a search without its result', stored({ search })],
  ])('has nothing for %s', (_, text) => {
    expect(parseOpenedResult(text)).toBeUndefined();
  });

  it.each([
    ['a place that is not a number', { index: '2', listed: 3 }],
    ['a place before the first', { index: -1, listed: 3 }],
    ['a place after the last that was listed', { index: 3, listed: 3 }],
    ['no number of listed snippets', { index: 0 }],
  ])('opens the document itself for a snippet with %s', (_, snippet) => {
    expect(parseOpenedResult(stored({ search, result, snippet }))).toEqual({ search, result });
  });

  it('lists no more snippets than a document can list', () => {
    const snippet = { index: 5, listed: maxSnippets * 10 };

    expect(parseOpenedResult(stored({ search, result, snippet }))?.snippet).toEqual({ index: 5, listed: maxSnippets });
  });

  it('lists at least the snippets that every document shows', () => {
    const snippet = { index: 0, listed: 1 };

    expect(parseOpenedResult(stored({ search, result, snippet }))?.snippet).toEqual({ index: 0, listed: shownSnippets });
  });
});
