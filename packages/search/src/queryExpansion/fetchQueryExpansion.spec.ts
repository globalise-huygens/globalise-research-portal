import { afterEach, describe, expect, it, vi } from 'vitest';
import fetchQueryExpansion, { toAllExpansions } from './fetchQueryExpansion';

const lexicon = { source_id: 'inthislex', source_name: 'INT Historisch Lexicon', expansions: ['paerd', 'peerd'], scores: [] };
const embeddings = { source_id: 'embeddings', source_name: 'Globalise Word Embeddings', expansions: ['Paard', 'paart', 'origo'], scores: [0.86, 0.6, 0.31] };

function answerWith(terms: object) {
  const fetch = vi.fn((_url: string) => Promise.resolve(new Response(JSON.stringify({ terms, query: '', original_query: '', query_expansion_template: '' }))));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

describe(fetchQueryExpansion.name, () => {
  afterEach(() => vi.unstubAllGlobals());

  it('asks for the words and phrases, a phrase in quotes', async () => {
    const fetch = answerWith({});

    await fetchQueryExpansion(['paard', 'wilde paarden']);

    expect(fetch.mock.calls[0][0]).toBe('https://kweepeer.globalise.nl?q=paard%20%22wilde%20paarden%22&include=embeddings,inthislex');
  });

  it('asks nothing without words', async () => {
    const fetch = answerWith({});

    expect((await fetchQueryExpansion([])).terms).toEqual({});
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps the variants that score well enough; a lexicon has no scores', async () => {
    answerWith({ paard: [lexicon, embeddings] });

    const { terms } = await fetchQueryExpansion(['paard']);

    expect(terms.paard.map((source) => source.expansions)).toEqual([['paerd', 'peerd'], ['Paard', 'paart']]);
  });

  it('leaves out a word of which no variant scores well enough, and words that were not asked', async () => {
    answerWith({ qqq: [{ ...embeddings, expansions: ['origo'], scores: [0.31] }], person: [lexicon], Paard: [lexicon] });

    expect(Object.keys((await fetchQueryExpansion(['qqq', 'paard'])).terms)).toEqual(['Paard']);
  });

  it('fails when the service fails, so that no answer is not taken for "no variants"', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
    await expect(fetchQueryExpansion(['paard'])).rejects.toThrow('offline');

    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('', { status: 503 }))));
    await expect(fetchQueryExpansion(['paard'])).rejects.toThrow('Failed to obtain query expansions');
  });
});

describe(toAllExpansions.name, () => {
  it('lists every variant of a word once', () => {
    const terms = { paard: [lexicon, { ...embeddings, expansions: ['paerd', 'Paard'] }] };

    expect(toAllExpansions({ terms, query: '', original_query: '', query_expansion_template: '' })).toEqual({ paard: ['Paard', 'paerd', 'peerd'] });
  });
});
