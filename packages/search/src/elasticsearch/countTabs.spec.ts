import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Client } from '@elastic/elasticsearch';
import { getQuery } from '@knaw-huc/searchfield';
import { fieldRegistry } from '../fields/fieldRegistry';
import { documentsIndex, type Tab } from '../fields/tabs';
import { maxRequestBytes, toRequestBytes } from './requestSize.server';
import { searchTimeout } from './searchMessages';

type Search = { index?: string; query?: object; size?: number };
type Answer = { hits: { total: { value: number } } } | { error: object } | { timed_out: true; hits: { total: { value: number } } };

const total = (value: number): Answer => ({ hits: { total: { value } } });
const allIndexes = [documentsIndex, 'person-objects', 'place-objects', 'ship-objects', 'organization-objects', 'polity-objects',
  'conversion-objects', 'thesaurus-objects'];

// An Elasticsearch whose indexes have `records` (a number, or what it answers instead), and that
// answers each count with `answer`
function fakeElastic(answer: (index: string) => Answer, records: Record<string, number | Answer> = {}) {
  const msearch = vi.fn(({ searches }: { searches: Search[] }) => {
    const pairs = searches.flatMap((header, at) => (at % 2 === 0 ? [{ index: header.index!, body: searches[at + 1] }] : []));
    const isForRecords = pairs.every(({ body }) => 'match_all' in (body.query ?? {})) && pairs.length === allIndexes.length;
    return Promise.resolve({
      responses: pairs.map(({ index }) => (isForRecords && msearch.mock.calls.length === 1 ? toAnswer(records[index] ?? 1) : answer(index))),
    });
  });
  // Looks up nothing: the queries below need no concepts or names
  const search = vi.fn(() => Promise.resolve({ hits: { hits: [] } }));
  return { elastic: { msearch, search } as unknown as Client, msearch };
}

const toAnswer = (records: number | Answer) => (typeof records === 'number' ? total(records) : records);

const parse = (source: string) => getQuery(source, { fields: fieldRegistry }).query!;
// Words that stay large in a zipped request: no two are alike
const randomWords = (count: number) => Array.from({ length: count }, () => `w${randomUUID().slice(0, 8)}`);
const countsOf = (counts: { tab: Tab; count: number | null }[]) => Object.fromEntries(counts.map(({ tab, count }) => [tab, count]));

// The module keeps which tabs have records, so each test loads it anew
async function loadCountTabs() {
  vi.resetModules();
  return (await import('./countTabs')).default;
}

describe('countTabs', () => {
  beforeEach(() => vi.clearAllMocks());

  it('counts every tab in one request', async () => {
    const countTabs = await loadCountTabs();
    const { elastic, msearch } = fakeElastic((index) => total(index.length));

    const counts = await countTabs(elastic, { query: parse('batavia') });

    expect(countsOf(counts)).toEqual({
      documents: documentsIndex.length, persons: 14, places: 13, ships: 12, organisations: 20, polities: 14, concepts: 17,
      conversions: 18,
    });
    // One request to see which tabs have records, which is kept, and one for the counts
    expect(msearch).toHaveBeenCalledTimes(2);
    const searches = msearch.mock.calls[1][0].searches;
    expect(searches.filter((_part, at) => at % 2 === 0).map(({ index }) => index)).toEqual(allIndexes);
    expect(searches[1]).toMatchObject({ size: 0, track_total_hits: true, timeout: searchTimeout });
    expect(searches[7]).toMatchObject({ query: { bool: { must: { match_phrase: { title: { query: 'batavia' } } } } } });

    await countTabs(elastic, { query: parse('zeelandia') });
    expect(msearch).toHaveBeenCalledTimes(3);
  });

  it('counts a tab with the selected values of its own filters', async () => {
    const countTabs = await loadCountTabs();
    const { elastic, msearch } = fakeElastic(() => total(1));

    await countTabs(elastic, { facets: { 'places.country': ['Japan'] } });

    const searches = msearch.mock.calls[1][0].searches as { query?: object }[];
    const places = searches[allIndexes.indexOf('place-objects') * 2 + 1];
    expect(places.query).toEqual({ bool: { filter: [{ terms: { placeCountry: ['Japan'] } }] } });
    // The documents have no such filter
    expect(searches[1].query).toEqual({ match_all: {} });
  });

  it('has no count for a tab that can’t search the query, and does not ask for one', async () => {
    const countTabs = await loadCountTabs();
    const { elastic, msearch } = fakeElastic(() => total(5));

    const counts = await countTabs(elastic, { query: parse('doctype:letter') });

    expect(countsOf(counts)).toEqual({
      documents: 5, persons: null, places: null, ships: null, organisations: null, polities: null, concepts: 5, conversions: null,
    });
    expect(counts.find(({ tab }) => tab === 'ships')).toEqual({ tab: 'ships', count: null });
    const searched = msearch.mock.calls[1][0].searches.filter((_part, at) => at % 2 === 0).map(({ index }) => index);
    expect(searched).toEqual([documentsIndex, 'thesaurus-objects']);
  });

  it('leaves out a tab whose index has no records', async () => {
    const countTabs = await loadCountTabs();
    const { elastic } = fakeElastic(() => total(3), { 'conversion-objects': 0, 'polity-objects': 0 });

    const counts = await countTabs(elastic, { query: parse('batavia') });

    expect(counts.map(({ tab }) => tab)).toEqual(['documents', 'persons', 'places', 'ships', 'organisations', 'concepts']);
  });

  it('keeps a tab whose records could not be counted: a failure is no count of 0', async () => {
    const countTabs = await loadCountTabs();
    const { elastic } = fakeElastic(() => total(3), { 'person-objects': { error: { type: 'unavailable_shards_exception' } }, 'ship-objects': 0 });

    const tabs = (await countTabs(elastic, { query: parse('batavia') })).map(({ tab }) => tab);

    expect(tabs).toContain('persons');
    expect(tabs).not.toContain('ships');
  });

  it('counts every record of every tab without a query', async () => {
    const countTabs = await loadCountTabs();
    const { elastic, msearch } = fakeElastic(() => total(7));

    const counts = await countTabs(elastic, {});

    expect(counts.every(({ count }) => count === 7)).toBe(true);
    expect(msearch.mock.calls[1][0].searches[1]).toMatchObject({ query: { match_all: {} } });
  });

  it('counts each tab with its own facets', async () => {
    const countTabs = await loadCountTabs();
    const { elastic, msearch } = fakeElastic(() => total(2));

    await countTabs(elastic, { query: parse('batavia'), facets: { ead: ['1.04.02'], date: ['1700:1710'] } });

    const [, documents, , persons] = msearch.mock.calls[1][0].searches;
    expect(JSON.stringify(documents.query)).toContain('eadIdPaths.tree');
    expect(JSON.stringify(documents.query)).toContain('dateBegin');
    expect(JSON.stringify(persons.query)).not.toContain('eadIdPaths.tree');
  });

  it('marks a count that failed or was stopped, and still gives the others', async () => {
    const countTabs = await loadCountTabs();
    const { elastic } = fakeElastic((index) => {
      if (index === documentsIndex) {return { error: { reason: 'too many clauses' } };}
      if (index === 'person-objects') {return { timed_out: true, hits: { total: { value: 10 } } };}
      return total(4);
    });

    const counts = await countTabs(elastic, { query: parse('batavia') });

    expect(counts.find(({ tab }) => tab === 'documents')).toEqual({ tab: 'documents', count: null, failed: true });
    expect(counts.find(({ tab }) => tab === 'persons')).toEqual({ tab: 'persons', count: null, failed: true });
    expect(counts.find(({ tab }) => tab === 'ships')).toEqual({ tab: 'ships', count: 4 });
  });

  it('counts the tabs in more requests when the search server does not take their searches in one', async () => {
    const countTabs = await loadCountTabs();
    const { elastic, msearch } = fakeElastic((index) => total(index.length));

    const counts = await countTabs(elastic, { query: parse(randomWords(400).join(' OR ')) });

    const [, ...requests] = msearch.mock.calls.map(([request]) => request.searches);
    expect(requests.length).toBeGreaterThan(1);
    expect(Math.max(...await Promise.all(requests.map(toRequestBytes)))).toBeLessThanOrEqual(maxRequestBytes);
    expect(countsOf(counts)).toEqual({
      documents: documentsIndex.length, persons: 14, places: 13, ships: 12, organisations: 20, polities: 14, concepts: 17,
      conversions: 18,
    });
  });

  it('marks the count of a tab whose search is too large for the search server, and still gives the others', async () => {
    const countTabs = await loadCountTabs();
    // The error of the module as `countTabs` has it, which was loaded anew
    const { RequestTooLargeError } = await import('./requestSize.server');
    const { elastic, msearch } = fakeElastic(() => total(4));
    // The connection of the client does not send such a request (requestSize.server.ts)
    const answer = msearch.getMockImplementation()!;
    msearch.mockImplementation(async (request) => {
      if (await toRequestBytes(request.searches) > maxRequestBytes) {
        throw new RequestTooLargeError();
      }
      return answer(request);
    });
    // The polities search every word in two fields, their names and those of their rulers: their
    // search is half as large again as that of the other tabs
    const query = parse(randomWords(1200).join(' OR '));

    const counts = await countTabs(elastic, { query });

    expect(counts.find(({ tab }) => tab === 'polities')).toEqual({ tab: 'polities', count: null, failed: true });
    expect(countsOf(counts.filter(({ tab }) => tab !== 'polities'))).toEqual({
      documents: 4, persons: 4, places: 4, ships: 4, organisations: 4, concepts: 4, conversions: 4,
    });
  });
});
