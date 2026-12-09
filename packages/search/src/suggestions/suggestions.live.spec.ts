import { describe, expect, it } from 'vitest';
import { getQuery } from '@knaw-huc/searchfield';
import elastic from '../elasticsearch/client.server';
import { fieldRegistry } from '../fields/fieldRegistry';
import { documentsIndex } from '../fields/tabs';
import compileQuery from '../indices/documents/compileQuery.server';
import resolveQuery from '../indices/resolveQuery.server';
import findSuggestions from './findSuggestions.server';
import { toPill } from './pillText';
import type { SuggestRequest } from './suggestionTypes';

// Asks the live indexes for suggestions, to check what they find. Not part of `pnpm test`:
//   LIVE_INDEX=true pnpm vitest run packages/search/src/suggestions/suggestions.live.spec.ts
const describeLive = describe.skipIf(process.env.LIVE_INDEX !== 'true');

const timeout = 30_000;

async function suggest(request: SuggestRequest) {
  const response = await findSuggestions(elastic, request);
  const group = (field: string) => response.groups.find((found) => found.field === field)?.suggestions ?? [];
  return { ...response, group, fields: response.groups.map(({ field }) => field) };
}

describeLive('suggestions on the live indexes', () => {
  describe('for words', () => {
    it('finds Hendrick Swaardecroon for "swaard", before persons who are found in fewer documents', async () => {
      const { group, fields } = await suggest({ text: 'swaard' });
      const [first, second] = group('person');

      expect(fields).not.toContain('place');
      expect(first).toMatchObject({ id: 'person:Person_26454', label: 'Hendrick Swaardecroon' });
      expect(first.documents).toBeGreaterThan(100);
      expect(first.documents).toBeGreaterThanOrEqual(second.documents ?? 0);
    }, timeout);

    it('counts what a search for the suggestion finds', async () => {
      const [first] = (await suggest({ text: 'swaard' })).group('person');
      const { query } = getQuery(toPill('person', first.id, first.label), { fields: fieldRegistry });
      const compiled = compileQuery(query!, { resolved: await resolveQuery(elastic, query!) });

      expect(first.documents).toBe((await elastic.count({ index: documentsIndex, query: compiled! })).count);
    }, timeout);

    it('keeps the words of a name together, and falls back to the last word', async () => {
      const name = await suggest({ text: 'hendrick swaa' });
      const lastWord = await suggest({ text: 'peper swaard' });

      expect(name.text).toBe('hendrick swaa');
      expect(name.group('person')[0].label).toBe('Hendrick Swaardecroon');
      expect(lastWord.text).toBe('swaard');
      expect(lastWord.group('person')[0].label).toBe('Hendrick Swaardecroon');
    }, timeout);

    it('finds records of every kind, with the preferred label and the name that matched', async () => {
      const { fields, group } = await suggest({ text: 'batav' });

      expect(fields).toEqual(expect.arrayContaining(['person', 'place', 'ship', 'organisation', 'polity', 'title']));
      expect(group('place')[0]).toMatchObject({ id: 'place:GLOB2_894', label: 'Jakarta', also: 'Batavia' });
      expect(group('place')[0].documents).toBeGreaterThan(100_000);
    }, timeout);

    it('finds a name with an accented letter, a concept and an event', async () => {
      expect((await suggest({ text: 'perzië' })).group('place')[0]).toMatchObject({ label: 'Persia', also: 'Perzië' });
      expect((await suggest({ text: 'koopman' })).group('concept').map(({ label }) => label)).toContain('merchant (voc)');
      expect((await suggest({ text: 'betaling' })).group('event').map(({ label }) => label)).toEqual(['Payment', 'Possession, trade, finances']);
    }, timeout);

    it('has nothing for a word that is no name, and for one letter', async () => {
      expect((await suggest({ text: 'xyzzyq' })).groups).toEqual([]);
      expect((await suggest({ text: 's' })).groups).toEqual([]);
    }, timeout);
  });

  describe('after a field', () => {
    it('finds only the suggestions of the field', async () => {
      expect((await suggest({ text: 'batav', field: 'person' })).fields).toEqual(['person']);
      expect((await suggest({ text: 'batav', field: 'place' })).fields).toEqual(['place']);
      expect((await suggest({ text: 'tern', field: 'settlement' })).group('settlement')[0]).toMatchObject({ label: 'Ternate', value: 'Ternate' });
    }, timeout);

    it('shows a concept with its English and Dutch label, its counts and its paths', async () => {
      const { group } = await suggest({ text: 'koopman', field: 'profession' });
      const merchant = group('profession').find(({ label }) => label === 'merchant (voc)')!;

      expect(merchant.also).toBe('koopman (voc)');
      expect(merchant.documents).toBeGreaterThan(1000);
      expect(merchant.persons).toBeGreaterThan(100);
      expect(merchant.paths!.map((path) => path.map(({ label }) => label).join(' › ')))
        .toContain('occupations by activity group › commerce and finance › commerce › merchant');
    }, timeout);

    it('puts the concept whose label is the text first, also when it has many labels', async () => {
      const { group, hierarchy } = await suggest({ text: 'kapitein', field: 'profession' });

      expect(group('profession')[0].label).toBe('captain');
      expect(hierarchy!.of.label).toBe('captain');
    }, timeout);

    it('has every way to a concept with more than one: a sailor is a maritime occupation and a rank', async () => {
      const [sailor] = (await suggest({ text: 'matroos', field: 'profession' })).group('profession');

      expect(sailor.label).toBe('sailor');
      expect(sailor.paths!.length).toBeGreaterThan(1);
    }, timeout);

    it('gives what is above and below the best match, each with something to find', async () => {
      const { hierarchy } = await suggest({ text: 'koopman', field: 'profession' });

      expect(hierarchy!.broader.map(({ label }) => label)).toEqual(['occupations by activity group', 'commerce and finance', 'commerce']);
      expect(hierarchy!.narrower.map(({ label }) => label)).toContain('merchant (voc)');
      for (const { documents = 0, persons = 0 } of [...hierarchy!.broader, ...hierarchy!.narrower]) {
        expect(documents + persons).toBeGreaterThan(0);
      }
      // A broader concept finds at least what the concept itself finds
      expect(hierarchy!.broader.at(-1)!.documents).toBeGreaterThanOrEqual(hierarchy!.of.documents!);
    }, timeout);

    it('leaves out a concept that nothing has, except after concept:, where it is marked', async () => {
      expect((await suggest({ text: 'binna', field: 'profession' })).groups).toEqual([]);

      const [binna] = (await suggest({ text: 'binna', field: 'concept' })).group('concept');
      expect(binna).toMatchObject({ label: 'binna', documents: 0, thesaurusOnly: true });
    }, timeout);

    it('starts at the top of the hierarchy without a text', async () => {
      const occupations = (await suggest({ text: '', field: 'profession' })).group('profession');
      const events = (await suggest({ text: '', field: 'event' })).group('event');

      expect(occupations.map(({ label }) => label)).toContain('occupations by activity group');
      expect(occupations.every(({ hasNarrower }) => hasNarrower)).toBe(true);
      // The categories of the event ontology that an event type of the index is in (six of the
      // seven; DECISIONS.md, decision 186), and that find something
      expect(events.length).toBeGreaterThanOrEqual(6);
      expect(events.every(({ documents = 0 }) => documents > 0)).toBe(true);
    }, timeout);
  });

  describe('opened', () => {
    it('gives the event types of a category, and the category of an event type', async () => {
      const category = (await suggest({ text: '', open: { field: 'event', id: 'category:possession' } })).hierarchy!;
      const eventType = (await suggest({ text: '', open: { field: 'event', id: 'Payment' } })).hierarchy!;

      expect(category.narrower.map(({ label }) => label)).toEqual(expect.arrayContaining(['Payment', 'Purchase']));
      expect(eventType.broader.map(({ label }) => label)).toEqual(['Possession, trade, finances']);
    }, timeout);

    it('gives what is above and below a concept, and nothing for a concept that is not known', async () => {
      const [merchant] = (await suggest({ text: 'koopman', field: 'profession' })).group('profession');
      const opened = (await suggest({ text: '', open: { field: 'profession', id: merchant.id } })).hierarchy!;

      expect(opened.of.id).toBe(merchant.id);
      expect(opened.narrower.length).toBeGreaterThan(0);
      expect((await suggest({ text: '', open: { field: 'profession', id: 'thesaurus:not-a-concept' } })).hierarchy).toBeUndefined();
    }, timeout);
  });
});
