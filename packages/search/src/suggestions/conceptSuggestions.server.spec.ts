import { describe, expect, it, vi } from 'vitest';
import type { Client } from '@elastic/elasticsearch';
import { documentsIndex } from '../fields/tabs';
import { findConcepts, getConceptHierarchy, type ConceptField } from './conceptSuggestions.server';
import type { FoundSuggestion } from './suggestionTypes';

// A small thesaurus. The documents and the persons know the occupations by their paths; nothing has "binna"
const concepts: Record<string, { label: string; title: string[] }> = {
  top: { label: 'occupations', title: ['beroepen', 'occupations'] },
  trade: { label: 'commerce', title: ['commerce', 'handel'] },
  merchant: { label: 'merchant', title: ['koopman', 'merchant'] },
  chief: { label: 'chief merchant', title: ['chief merchant', 'opper koopman'] },
  rank: { label: 'rank', title: ['rang', 'rank'] },
  binna: { label: 'binna', title: ['binna', 'koopbinna'] },
};
const pathsOfDocuments = ['top', 'top|trade', 'top|trade|merchant', 'top|trade|merchant|chief', 'rank', 'rank|chief'];
// The persons have the same paths, with `thesaurus:` before every id
const pathsOfPersons = pathsOfDocuments.map((path) => path.split('|').map((id) => `thesaurus:${id}`).join('|'));
const documentCounts: Record<string, number> = { top: 900, trade: 500, merchant: 300, chief: 40, rank: 700, binna: 0 };
const personCounts: Record<string, number> = { top: 90, trade: 50, merchant: 30, chief: 4, rank: 70, binna: 0 };
const dutchLabels = new Map([['merchant', 'koopman'], ['trade', 'handel']]);

// The counts and the Dutch labels have their own tests; here they come from the lists above
vi.mock('./countDocuments.server', async (original) => ({
  ...await original<typeof import('./countDocuments.server')>(),
  default: (_elastic: Client, pills: string[]) =>
    Promise.resolve(pills.map((pill) => documentCounts[decodeURIComponent(pill.split('|')[1]).replace('thesaurus:', '')] ?? 0)),
}));
vi.mock('./dutchLabels.server', () => ({ findDutchLabels: () => Promise.resolve(dutchLabels) }));

type Search = { index?: string; query?: { ids?: { values: string[] }; prefix?: { title: { value: string } } }; aggs?: { paths: { terms: { include: string } } } };
type PersonCount = { query: { bool: { should: { match_phrase: Record<string, string> }[] } } };

// An Elasticsearch with the thesaurus and the paths above. `failPaths` makes the aggregations fail
function fakeElastic({ failPaths = false } = {}) {
  const toHit = (id: string) => ({ _id: `thesaurus:${id}`, _source: concepts[id] });
  const search = vi.fn(({ query }: Search) => {
    const ids = query?.ids
      ? query.ids.values.map((id) => id.replace('thesaurus:', '')).filter((id) => id in concepts)
      : Object.keys(concepts).filter((id) => concepts[id].title.some((name) => name.split(' ').some((word) => word.startsWith(query!.prefix!.title.value))));
    return Promise.resolve({ hits: { hits: ids.map(toHit) } });
  });
  const msearch = vi.fn(({ searches }: { searches: (Search | PersonCount)[] }) => Promise.resolve({
    responses: searches.filter((_, position) => position % 2 === 1).map((body, position) => {
      const { index } = searches[position * 2] as Search;
      if ('aggs' in body && body.aggs) {
        if (failPaths) {
          return { error: { reason: 'too many requests' }, status: 429 };
        }
        const include = new RegExp(`^(?:${body.aggs.paths.terms.include})$`);
        const paths = index === documentsIndex ? pathsOfDocuments : pathsOfPersons;
        const toCount = (path: string) => documentCounts[path.split('|').pop()!.replace('thesaurus:', '')];
        return { aggregations: { paths: { buckets: paths.filter((path) => include.test(path)).map((key) => ({ key, doc_count: toCount(key) })) } } };
      }
      // The persons are counted by the concept as their paths name it, anywhere in a path
      const [[field, id]] = Object.entries((body as PersonCount).query.bool.should[0].match_phrase);
      const isOfPersons = index === 'person-objects' && field === 'personOccupation' && id.startsWith('thesaurus:');
      return { hits: { total: { value: isOfPersons ? personCounts[id.replace('thesaurus:', '')] ?? 0 : 0 } } };
    }),
  }));
  return { search, msearch } as unknown as Client;
}

const profession: ConceptField = {
  name: 'profession',
  paths: [{ index: documentsIndex, field: 'professionIdPaths.tree' }, { index: 'person-objects', field: 'personOccupation.tree' }],
};

const pathsOf = ({ paths = [] }: FoundSuggestion) => paths.map((path) => path.map(({ label }) => label).join(' › '));

describe(findConcepts.name, () => {
  it('finds the concepts with a label that fits, the best fit first, with their counts and labels', async () => {
    const found = await findConcepts(fakeElastic(), profession, 'koopman', { size: 10, keepUnused: false });

    expect(found.map(({ label }) => label)).toEqual(['merchant', 'chief merchant']);
    expect(found[0]).toMatchObject({
      field: 'profession', id: 'thesaurus:merchant', also: 'koopman', documents: 300, persons: 30, hasNarrower: true,
    });
  });

  it('shows where a concept sits, with every path of a concept that is on more than one', async () => {
    const [merchant, chief] = await findConcepts(fakeElastic(), profession, 'koopman', { size: 10, keepUnused: false });

    expect(pathsOf(merchant)).toEqual(['occupations › commerce']);
    expect(pathsOf(chief)).toEqual(['occupations › commerce › merchant', 'rank']);
    expect(chief.hasNarrower).toBe(false);
  });

  it('leaves out a concept that nothing has, or marks it when asked to keep it', async () => {
    const used = await findConcepts(fakeElastic(), profession, 'koop', { size: 10, keepUnused: false });
    const all = await findConcepts(fakeElastic(), profession, 'koop', { size: 10, keepUnused: true });

    expect(used.map(({ label }) => label)).not.toContain('binna');
    expect(all[all.length - 1]).toMatchObject({ label: 'binna', documents: 0, thesaurusOnly: true, paths: [] });
  });

  it('shows the label that matched when neither the English nor the Dutch one shows the text', async () => {
    const [chief] = await findConcepts(fakeElastic(), profession, 'opper', { size: 10, keepUnused: false });

    expect(chief).toMatchObject({ label: 'chief merchant', also: 'opper koopman' });
  });

  it('starts at the top of the paths without a text, the most used first', async () => {
    const top = await findConcepts(fakeElastic(), profession, '', { size: 10, keepUnused: false });

    expect(top.map(({ label, hasNarrower }) => [label, hasNarrower])).toEqual([['occupations', true], ['rank', true]]);
  });

  it('fails when the paths can’t be read, in place of showing concepts without their place', async () => {
    await expect(findConcepts(fakeElastic({ failPaths: true }), profession, 'koopman', { size: 10, keepUnused: false }))
      .rejects.toThrow('The paths of the concepts could not be read');
  });
});

describe(getConceptHierarchy.name, () => {
  it('gives the concepts above a concept, from the top down, each with what is above it', async () => {
    const { of, broader } = (await getConceptHierarchy(fakeElastic(), profession, 'thesaurus:merchant'))!;

    expect(of).toMatchObject({ label: 'merchant', documents: 300, hasNarrower: true });
    expect(broader.map((concept) => [concept.label, pathsOf(concept), concept.documents])).toEqual([
      ['occupations', [], 900],
      ['commerce', ['occupations'], 500],
    ]);
    expect(broader.every(({ hasNarrower }) => hasNarrower)).toBe(true);
  });

  it('gives the concepts right below it, with the path to them', async () => {
    const { narrower } = (await getConceptHierarchy(fakeElastic(), profession, 'thesaurus:merchant'))!;

    expect(narrower.map((concept) => [concept.label, pathsOf(concept), concept.hasNarrower])).toEqual([
      ['chief merchant', ['occupations › commerce › merchant'], false],
    ]);
  });

  it('gives every concept above a concept that is on more than one path', async () => {
    const { broader, narrower } = (await getConceptHierarchy(fakeElastic(), profession, 'thesaurus:chief'))!;

    expect(broader.map(({ label }) => label)).toEqual(['occupations', 'commerce', 'merchant', 'rank']);
    expect(narrower).toEqual([]);
  });

  it('has nothing for a concept that the thesaurus does not have', async () => {
    expect(await getConceptHierarchy(fakeElastic(), profession, 'thesaurus:unknown')).toBeUndefined();
  });
});
