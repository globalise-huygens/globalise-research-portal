import { describe, expect, it } from 'vitest';
import { getQuery } from '@knaw-huc/searchfield';
import type { QueryDslQueryContainer } from '@elastic/elasticsearch/lib/api/types';
import elastic from '../../elasticsearch/client.server';
import { parseAnnotatedText, type AnnotatedSegment } from '../../elasticsearch/parseAnnotatedText';
import { toAnnotationToken } from '../../fields/annotationTypes';
import { canSearch, fieldRegistry } from '../../fields/fieldRegistry';
import { getItems, getMenu } from '../../queryBuilder/menu';
import { getSearchQuery } from '../../elasticsearch/elastic.server';
import { searchTimeout } from '../../elasticsearch/searchMessages';
import fetchQueryExpansion, { toAllExpansions } from '../../queryExpansion/fetchQueryExpansion';
import compileQuery from './compileQuery.server';
import documents from './index';
import resolveQuery from '../resolveQuery.server';

// Runs queries against the live documents index, to check what they find. Not part of `pnpm test`:
//   LIVE_INDEX=true pnpm vitest run packages/search/src/indices/documents/documentsQuery.live.spec.ts
const describeLive = describe.skipIf(process.env.LIVE_INDEX !== 'true');

const index = documents.esIndex;
const timeout = 30_000;

async function compile(source: string, expansions?: Record<string, string[]>) {
  const { query, diagnostics } = getQuery(source, { fields: fieldRegistry });
  expect(diagnostics, source).toEqual([]);
  return compileQuery(query!, { resolved: await resolveQuery(elastic, query!), expansions });
}

async function count(query: QueryDslQueryContainer): Promise<number> {
  return (await elastic.count({ index, query })).count;
}

// The marked parts of the snippets of the first results: the words that the query found
async function marks(query: QueryDslQueryContainer, size = 10): Promise<AnnotatedSegment[]> {
  const result = await elastic.search({
    index, size, _source: false, query,
    highlight: { fields: { annotatedText: { type: 'annotated' } } },
  });
  const found = result.hits.hits
    .flatMap((hit) => hit.highlight?.annotatedText ?? [])
    .flatMap((snippet) => parseAnnotatedText(snippet).segments)
    .filter(isMarked);
  expect(found.length).toBeGreaterThan(0);
  return found;
}

// The documents of a query that are not within the years: there should be none
function outsideYears(query: QueryDslQueryContainer, from: number, to: number): QueryDslQueryContainer {
  return {
    bool: {
      must: [query],
      should: [{ range: { dateBegin: { gt: `${to}-12-31` } } }, { range: { dateEnd: { lt: `${from}-01-01` } } }],
      minimum_should_match: 1,
    },
  };
}

const isMarked = (segment: AnnotatedSegment) => segment.annotations.some((annotation) => annotation.startsWith('_hit_term='));
const hasType = (segment: AnnotatedSegment, type: string) => segment.annotations.includes(toAnnotationToken(type));

describeLive('the worked examples of #122, section 4', () => {
  it('finds payments near Batavia in 1680-1690', async () => {
    const query = await compile('(place:Batavia event:Payment)~5 year:1680-1690');
    const found = await marks(query);

    expect(found.some((mark) => hasType(mark, 'Place') && /batavia/i.test(mark.value))).toBe(true);
    expect(found.some((mark) => hasType(mark, 'Payment'))).toBe(true);
    expect(await count(outsideYears(query, 1680, 1690))).toBe(0);
  }, timeout);

  it('finds batavia where it is not a place', async () => {
    const found = await marks(await compile('batavia NOT IN place:*'), 30);

    const batavias = found.filter((mark) => /batavia/i.test(mark.value));
    expect(batavias.length).toBeGreaterThan(0);
    expect(batavias.filter((mark) => hasType(mark, 'Place'))).toEqual([]);
  }, timeout);

  it('finds a person by name', async () => {
    const found = await marks(await compile('person:"Hendrick Swaardecroon"'));

    expect(found.every((mark) => /hendrick|swaardecroon/i.test(mark.value))).toBe(true);
  }, timeout);

  it('finds a picked person by every spelling of the record', async () => {
    const picked = '@{Person|https://id.globalise.nl/hdl:20.500.14722/person:Person_26454|Hendrick%20Swaardecroon}';
    const found = await marks(await compile(picked), 50);

    // The record has four spellings; the text has "Hendrick Swaardecroon" and "Hendrik Swaardecroon" as a person
    expect(found.every((mark) => /hendri|swaardecroon/i.test(mark.value))).toBe(true);
    expect(found.some((mark) => /hendrik/i.test(mark.value))).toBe(true);
    expect(await count(await compile(picked))).toBeGreaterThan(await count(await compile('person:"Hendrick Swaardecroon"')));
  }, timeout);

  it('finds an occupation with its narrower occupations', async () => {
    const military = await count(await compile('profession:"Military occupations"'));
    const soldiers = await count(await compile('profession:soldaat'));
    const soldiersOutsideMilitary = await count({
      bool: { must: [await compile('profession:soldaat')], must_not: [await compile('profession:"Military occupations"')] },
    });

    expect(soldiers).toBeGreaterThan(0);
    expect(military).toBeGreaterThan(soldiers);
    expect(soldiersOutsideMilitary).toBe(0);
  }, timeout);

  it('marks the mentions of an occupation and its narrower occupations', async () => {
    const found = await marks(await compile('profession:"Military occupations"'));

    expect(found.length).toBeGreaterThan(0);
    expect(found.every((mark) => mark.annotations.some((annotation) => annotation.startsWith('personId:')))).toBe(true);
  }, timeout);

  it('finds letters, documents from Ternate, and words with a wildcard', async () => {
    expect(await count(await compile('doctype:letter'))).toBeGreaterThan(0);
    expect(await count(await compile('settlement:Ternate slav*'))).toBeGreaterThan(0);
    expect(await count(await compile('settlement:ternate Slav*'))).toBe(await count(await compile('settlement:Ternate slav*')));
  }, timeout);

  it('keeps a wildcard of a settlement within one settlement: b*n is not Batavia,Ceylon', async () => {
    expect(await count(await compile('settlement:b*n'))).toBe(await count(await compile('settlement:(Bengalen OR Banjarmasin)')));
    expect(await count(await compile('settlement:java*'))).toBe(await count(await compile('settlement:"Java\'s (Noord-) Oostkust"')));
    expect(await count(await compile('settlement:?anda'))).toBe(await count(await compile('settlement:Banda')));
  }, timeout);

  it('fits a wildcard of a language to its English name and to its code', async () => {
    expect(await count(await compile('language:Fren*'))).toBe(await count(await compile('language:French')));
    expect(await count(await compile('language:p*'))).toBe(await count(await compile('language:(Portuguese OR Persian)')));
    expect(await count(await compile('language:Hebrew'))).toBe(await count(await compile('language:heb')));
  }, timeout);
});

describeLive('words', () => {
  it('finds no document with the word after NOT', async () => {
    const withNagelen = { bool: { must: [await compile('peper NOT nagelen'), { match: { annotatedText: 'nagelen' } }] } };

    expect(await count(await compile('peper NOT nagelen'))).toBeGreaterThan(0);
    expect(await count(withNagelen)).toBe(0);
  }, timeout);

  it('finds only documents with both words', async () => {
    const both = await compile('peper nagelen');
    const withBoth = { bool: { must: [both, { match: { annotatedText: 'peper' } }, { match: { annotatedText: 'nagelen' } }] } };

    expect(await count(both)).toBeGreaterThan(0);
    expect(await count(withBoth)).toBe(await count(both));
  }, timeout);

  it('finds a word with a hyphen as a phrase, and a regular expression whatever its capitals', async () => {
    const hyphenated = await count(await compile('gouverneur-generaal'));

    expect(hyphenated).toBe(await count(await compile('"gouverneur generaal"')));
    expect(hyphenated).toBeLessThan(await count(await compile('gouverneur generaal')));
    expect(await count(await compile('/Bata.ia/'))).toBe(await count(await compile('/bata.ia/')));
    expect(await count(await compile('/Bata.ia/'))).toBeGreaterThan(0);
  }, timeout);

  it('leaves out a term of only punctuation, also inside ( … )~N', async () => {
    expect(await count(await compile('(peper - nagelen)~5'))).toBe(await count(await compile('(peper nagelen)~5')));
    expect(await count(await compile('(peper nagelen)~5'))).toBeGreaterThan(0);
  }, timeout);

  it('finds a wildcard at both ends within the time that a search gets', async () => {
    const result = await elastic.search({ index, size: 10, _source: false, timeout: searchTimeout, query: await compile('*javaans*') });

    expect(result.timed_out).toBe(false);
    expect(result.hits.hits.length).toBe(10);
  }, timeout);

  it('finds more with the spelling variants of a word', async () => {
    const plain = await count(await compile('paard'));
    const expanded = await count(await compile('paard', { paard: ['paerd', 'peerd'] }));
    const inPill = await count(await compile('place:paard', { paard: ['paerd', 'peerd'] }));

    expect(expanded).toBeGreaterThan(plain);
    expect(inPill).toBe(await count(await compile('place:paard')));
  }, timeout);
});

describeLive('filters', () => {
  it('keeps the documents of the years of the date filter, on top of the query and a facet', async () => {
    const { query } = getQuery('peper', { fields: fieldRegistry });
    const kamerZeeland = '05a67eb9-c02d-58de-9bd7-e39fea577b4c';
    const filtered = await getSearchQuery(elastic, documents, query!, { selected: { date: ['1700:1710'], ead: [kamerZeeland] } });
    const onlyFacet = await getSearchQuery(elastic, documents, query!, { selected: { ead: [kamerZeeland] } });

    expect(await count(filtered!)).toBeGreaterThan(0);
    expect(await count(filtered!)).toBeLessThan(await count(onlyFacet!));
    expect(await count(outsideYears(filtered!, 1700, 1710))).toBe(0);
  }, timeout);
});

describeLive('pills', () => {
  it('finds a picked place by its id', async () => {
    const found = await marks(await compile('@{Place|https://id.globalise.nl/hdl:20.500.14722/place:GLOB2_894|Batavia}'));

    expect(found.every((mark) => mark.annotations.includes('placeId:GLOB2_894'))).toBe(true);
  }, timeout);

  it('finds any ship, any event and an event category', async () => {
    expect(await count(await compile('ship:*'))).toBeGreaterThan(0);
    expect(await count(await compile('event:*'))).toBeGreaterThan(await count(await compile('event:"Movement & transport"')));
    expect(await count(await compile('event:"Movement & transport"'))).toBeGreaterThan(await count(await compile('event:Voyage')));
  }, timeout);

  it('finds the ids of places in the text by a wildcard', async () => {
    const one = await count(await compile('placeId:GLOB2_894'));
    const several = await count(await compile('placeId:GLOB2_89*'));

    expect(one).toBeGreaterThan(0);
    expect(several).toBeGreaterThan(one);
  }, timeout);

  it('finds the polities with a name that fits a wildcard', async () => {
    const found = await marks(await compile('polity:Matar*'));

    expect(found.some((mark) => /mataram/i.test(mark.value))).toBe(true);
  }, timeout);

  it('finds the place mentions of a polity by all its names', async () => {
    const found = await marks(await compile('polity:Siam'));

    expect(found.length).toBeGreaterThan(0);
    expect(found.every((mark) => hasType(mark, 'Place'))).toBe(true);
  }, timeout);

  it('finds metadata: title, year, inventory, archive', async () => {
    expect(await count(await compile('title:missive'))).toBeGreaterThan(0);
    const inventory = await count(await compile('inventory:1053'));
    expect(inventory).toBeGreaterThan(0);
    expect(inventory).toBeLessThan(await count(await compile('year:*')));
    expect(await count({ bool: { must: [await compile('inventory:1053')], must_not: [{ term: { inventoryNumber: '1053' } }] } })).toBe(0);
    expect(await count(await compile('archive:"kamer zeeland"'))).toBeGreaterThan(0);
    expect(await count(await compile('settlement:*'))).toBeLessThan(await count(await compile('year:*')));
  }, timeout);

  it('marks the words of the query in the translation, and none of it for "any translation"', async () => {
    const translationMarks = async (source: string) => {
      const result = await elastic.search({
        index, size: 5, _source: false, query: await compile(source),
        highlight: { fields: { translation: { max_analyzed_offset: 999_999 } } },
      });
      expect(result.hits.hits.length).toBeGreaterThan(0);
      return result.hits.hits.flatMap((hit) => hit.highlight?.translation ?? []);
    };

    expect((await translationMarks('translation:(pepper) place:Batavia')).length).toBeGreaterThan(0);
    expect(await translationMarks('translation:* place:Batavia')).toEqual([]);
    // All but the documents with an empty translation
    const all = await count({ match_all: {} });
    const translated = await count(await compile('translation:*'));
    expect(translated).toBeLessThan(all);
    expect(translated).toBeGreaterThan(all * 0.99);
  }, timeout);

  it('finds a status and an identity by the concept ids in the text', async () => {
    expect(await count(await compile('status:weduwe'))).toBeGreaterThan(0);
    expect(await count(await compile('ethnicity:Chinees'))).toBeGreaterThan(0);
    expect(await count(await compile('(status:weduwe place:Batavia)~10'))).toBeGreaterThan(0);
  }, timeout);
});

describeLive('spelling variants from kweepeer', () => {
  it('answers per word, and leaves out the variants of a made-up word', async () => {
    const { terms } = await fetchQueryExpansion(['zadel', 'paard', 'qqqzzzxxy']);

    expect(Object.keys(terms).sort()).toEqual(['paard', 'zadel']);
    expect(toAllExpansions({ terms, query: '', original_query: '', query_expansion_template: '' }).paard).toContain('paerd');
  }, timeout);
});

describeLive('the examples of the + menu', () => {
  // Of the fields that the documents search: `country:` and `scheme:` are of the records alone
  const examples = getItems(getMenu())
    .flatMap(({ example, field }) => (example && (!field || canSearch(field, 'documents')) ? [example] : []));

  it.each(examples)('finds documents with %s', async (example) => {
    expect(await count(await compile(example))).toBeGreaterThan(0);
  }, timeout);
});
