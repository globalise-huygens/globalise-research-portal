import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Client } from '@elastic/elasticsearch';
import findSuggestions from './findSuggestions.server';
import type { FoundSuggestion } from './suggestionTypes';

// Each kind of suggestion has its own tests; here they answer with what the test gives them
const records = vi.hoisted(() => vi.fn());
const concepts = vi.hoisted(() => ({ findConcepts: vi.fn(), getConceptHierarchy: vi.fn() }));
const documents = vi.hoisted(() => ({ findTitles: vi.fn(), findValues: vi.fn() }));
vi.mock('./recordSuggestions.server', () => ({ default: records }));
vi.mock('./conceptSuggestions.server', () => concepts);
vi.mock('./documentSuggestions.server', () => documents);
vi.mock('./countDocuments.server', () => ({ default: (_elastic: Client, sources: string[]) => Promise.resolve(sources.map(() => 5)) }));

const elastic = {} as Client;

// With which field and options the lookups were asked
type RecordCall = [Client, field: string, index: string, text: string, size: number];
type ConceptCall = [Client, field: { name: string }, text: string, options: { size: number; keepUnused: boolean }];
const recordCalls = () => records.mock.calls as RecordCall[];
const conceptCalls = () => concepts.findConcepts.mock.calls as ConceptCall[];
const suggestion = (field: string, label: string, more: Partial<FoundSuggestion> = {}): FoundSuggestion => ({ field, id: `${field}:${label}`, label, ...more });

describe(findSuggestions.name, () => {
  beforeEach(() => {
    vi.resetAllMocks();
    records.mockResolvedValue([]);
    concepts.findConcepts.mockResolvedValue([]);
    documents.findTitles.mockResolvedValue([]);
    documents.findValues.mockResolvedValue([]);
  });

  describe('for words', () => {
    it('asks every kind, three of each, and leaves out the groups without a match', async () => {
      records.mockImplementation((_elastic, field: string) => Promise.resolve(field === 'person' ? [suggestion('person', 'Hendrick Swaardecroon')] : []));
      documents.findTitles.mockResolvedValue([suggestion('title', 'Missive van Swaardecroon')]);

      const { text, groups } = await findSuggestions(elastic, { text: ' swaard ' });

      expect(text).toBe('swaard');
      expect(groups.map(({ field }) => field)).toEqual(['person', 'title']);
      expect(recordCalls().map(([, field, , , size]) => [field, size]))
        .toEqual([['person', 3], ['place', 3], ['ship', 3], ['organisation', 3], ['polity', 3]]);
      // Of the concept fields only the thesaurus as a whole, without what nothing has
      expect(conceptCalls().map(([, field, , options]) => [field.name, options]))
        .toEqual([['concept', { size: 3, keepUnused: false }]]);
    });

    it('asks for three times as many when a longer list is asked for, twice at most, and says whether there can be more', async () => {
      const three = ['Jan', 'Jan Jansz', 'Jan Pietersz'].map((label) => suggestion('person', label));
      records.mockImplementation((_elastic, field: string) => Promise.resolve(field === 'person' ? three : []));
      const sizes = () => [...new Set(recordCalls().map(([, , , , size]) => size))];

      // A group that is as long as was asked for can have more
      expect((await findSuggestions(elastic, { text: 'jan' })).hasMore).toBe(true);
      expect(sizes()).toEqual([3]);

      records.mockClear();
      expect((await findSuggestions(elastic, { text: 'jan', more: 1 })).hasMore).toBeUndefined();
      expect(sizes()).toEqual([9]);

      records.mockClear();
      await findSuggestions(elastic, { text: 'jan', more: 2 });
      expect(sizes()).toEqual([27]);
    });

    it('offers no longer list than the longest', async () => {
      const many = Array.from({ length: 90 }, (_, at) => suggestion('person', `Jan ${at}`));
      records.mockResolvedValue(many);

      expect((await findSuggestions(elastic, { text: 'jan', field: 'person' })).hasMore).toBe(true);
      expect((await findSuggestions(elastic, { text: 'jan', field: 'person', more: 1 })).hasMore).toBe(true);
      expect(recordCalls().at(-1)?.[4]).toBe(30);
      expect((await findSuggestions(elastic, { text: 'jan', field: 'person', more: 2 })).hasMore).toBeUndefined();
      expect(recordCalls().at(-1)?.[4]).toBe(90);
    });

    it('finds an event by its Dutch name, with the number of its documents', async () => {
      const { groups } = await findSuggestions(elastic, { text: 'betaling' });

      expect(groups).toEqual([{ field: 'event', suggestions: [
        expect.objectContaining({ label: 'Payment', documents: 5 }),
        expect.objectContaining({ label: 'Possession, trade, finances', documents: 5 }),
      ] }]);
    });

    it('asks for the last word when no name has all the words', async () => {
      records.mockImplementation((_elastic, field: string, _index, text: string) =>
        Promise.resolve(field === 'person' && text === 'swaard' ? [suggestion('person', 'Hendrick Swaardecroon')] : []));

      const { text, groups } = await findSuggestions(elastic, { text: 'peper swaard' });

      expect(text).toBe('swaard');
      expect(groups.map(({ field }) => field)).toEqual(['person']);
    });

    it('still answers when one kind can’t be asked', async () => {
      records.mockImplementation((_elastic, field: string) =>
        (field === 'person' ? Promise.reject(new Error('down')) : Promise.resolve(field === 'place' ? [suggestion('place', 'Batavia')] : [])));

      expect((await findSuggestions(elastic, { text: 'batav' })).groups.map(({ field }) => field)).toEqual(['place']);
    });

    it('asks nothing for one letter, and has nothing for a word that nothing is called', async () => {
      expect(await findSuggestions(elastic, { text: 's' })).toEqual({ text: 's', groups: [] });
      expect(records).not.toHaveBeenCalled();
      expect(await findSuggestions(elastic, { text: 'xyzzy' })).toEqual({ text: 'xyzzy', groups: [] });
    });
  });

  describe('after a field', () => {
    it('asks only that field, ten of it', async () => {
      records.mockResolvedValue([suggestion('person', 'Hendrick Swaardecroon')]);

      const { groups } = await findSuggestions(elastic, { text: 'swaa', field: 'person' });

      expect(groups.map(({ field }) => field)).toEqual(['person']);
      expect(records).toHaveBeenCalledExactlyOnceWith(elastic, 'person', 'person-objects', 'swaa', 10);
      expect(concepts.findConcepts).not.toHaveBeenCalled();
      expect(documents.findTitles).not.toHaveBeenCalled();
    });

    it('gives what is above and below the best match of a concept field, not of a concept that nothing has', async () => {
      const merchant = suggestion('profession', 'merchant', { id: 'thesaurus:merchant', hasNarrower: true });
      const binna = suggestion('concept', 'binna', { id: 'thesaurus:binna', thesaurusOnly: true });
      concepts.getConceptHierarchy.mockResolvedValue({ of: merchant, broader: [], narrower: [] });

      concepts.findConcepts.mockResolvedValue([merchant]);
      expect((await findSuggestions(elastic, { text: 'koopman', field: 'profession' })).hierarchy?.of).toBe(merchant);
      expect(concepts.getConceptHierarchy.mock.calls[0][2]).toBe('thesaurus:merchant');

      concepts.findConcepts.mockResolvedValue([binna]);
      expect((await findSuggestions(elastic, { text: 'binna', field: 'concept' })).hierarchy).toBeUndefined();
    });

    it('keeps the concepts that nothing has only for the thesaurus as a whole', async () => {
      await findSuggestions(elastic, { text: 'binna', field: 'concept' });
      await findSuggestions(elastic, { text: 'binna', field: 'profession' });

      expect(conceptCalls().map(([, , , options]) => options.keepUnused)).toEqual([true, false]);
    });

    it('starts at the top for a concept field or the events without a value, and has nothing for other fields', async () => {
      concepts.findConcepts.mockResolvedValue([suggestion('profession', 'occupations')]);

      expect((await findSuggestions(elastic, { text: '', field: 'profession' })).groups).toHaveLength(1);
      expect((await findSuggestions(elastic, { text: '', field: 'event' })).groups[0].suggestions).toHaveLength(7);
      expect((await findSuggestions(elastic, { text: '', field: 'person' })).groups).toEqual([]);
      expect(records).not.toHaveBeenCalled();
    });

    it('has nothing for a field that is none, or that has no suggestions', async () => {
      expect((await findSuggestions(elastic, { text: 'swaa', field: 'nofield' })).groups).toEqual([]);
      expect((await findSuggestions(elastic, { text: '1680', field: 'year' })).groups).toEqual([]);
    });
  });

  describe('opened', () => {
    it('gives the event types of a category, each with its documents', async () => {
      const { hierarchy, groups } = await findSuggestions(elastic, { text: '', open: { field: 'event', id: 'category:possession' } });

      expect(groups).toEqual([]);
      expect(hierarchy?.of).toMatchObject({ label: 'Possession, trade, finances', documents: 5 });
      expect(hierarchy?.narrower.map(({ label }) => label))
        .toEqual(['Acquisition', 'Declared acquisition', 'Payment', 'Purchase', 'Production', 'Possession', 'Obligation']);
    });

    it('asks the hierarchy of a concept by the paths of its field, and has none for a field without one', async () => {
      await findSuggestions(elastic, { text: '', open: { field: 'status', id: 'thesaurus:free' } });

      expect(concepts.getConceptHierarchy.mock.calls[0][1]).toMatchObject({ name: 'status', paths: [{ index: 'person-objects', field: 'personStatus.tree' }] });
      expect((await findSuggestions(elastic, { text: '', open: { field: 'person', id: 'thesaurus:free' } })).hierarchy).toBeUndefined();
      expect((await findSuggestions(elastic, { text: '', open: { field: 'nofield', id: 'thesaurus:free' } })).hierarchy).toBeUndefined();
    });
  });
});
