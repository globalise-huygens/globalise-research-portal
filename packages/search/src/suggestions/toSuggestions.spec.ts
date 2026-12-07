import { describe, expect, it } from 'vitest';
import type { Typing } from '@knaw-huc/searchfield';
import { fromOpenKey, toOpenKey, toOpenedSuggestions, toSuggestRequest, toSuggestions } from './toSuggestions';
import type { FoundSuggestion, Hierarchy, SuggestResponse } from './suggestionTypes';

const words = (text: string, from = 0): Typing => ({ kind: 'words', text, from, to: from + text.length });
const value = (field: string, text: string): Typing =>
  ({ kind: 'value', field, text, from: 0, to: field.length + 1 + text.length, quoted: false });

const swaardecroon: FoundSuggestion = { field: 'person', id: 'person:Person_26454', label: 'Hendrick Swaardecroon', documents: 266 };
const merchant: FoundSuggestion = {
  field: 'profession', id: 'thesaurus:merchant', label: 'merchant (voc)', also: 'koopman (voc)', documents: 93013, persons: 3403,
  paths: [[{ id: 'thesaurus:commerce', label: 'commerce' }, { id: 'thesaurus:trader', label: 'merchant' }]], hasNarrower: true,
};
const payment: FoundSuggestion = {
  field: 'event', id: 'Payment', label: 'Payment', also: 'Betaling', value: 'Payment', documents: 113366,
  paths: [[{ id: 'category:possession', label: 'Possession, trade, finances' }]], hasNarrower: false,
};

const labels = (typing: Typing, response?: SuggestResponse) => toSuggestions(typing, response).options.map(({ label }) => label);

describe(toSuggestRequest.name, () => {
  it('asks for words and for the value of a field, from two letters on', () => {
    expect(toSuggestRequest(words('swaard '))).toEqual({ text: 'swaard' });
    expect(toSuggestRequest(value('person', 'swaa'))).toEqual({ text: 'swaa', field: 'person' });
    expect(toSuggestRequest(words('s'))).toBeUndefined();
    expect(toSuggestRequest(value('person', 's'))).toBeUndefined();
  });

  it('asks for a field without a value: the top of its hierarchy', () => {
    expect(toSuggestRequest(value('profession', ''))).toEqual({ text: '', field: 'profession' });
  });

  it('asks for a longer list when one was asked for', () => {
    expect(toSuggestRequest(words('swaard'), 1)).toEqual({ text: 'swaard', more: 1 });
    expect(toSuggestRequest(value('person', 'swaa'), 2)).toEqual({ text: 'swaa', field: 'person', more: 2 });
    expect(toSuggestRequest(value('person', 'swaa'), 0)).toEqual({ text: 'swaa', field: 'person' });
  });
});

describe('a list that can be longer', () => {
  const found: SuggestResponse = { text: 'swaard', groups: [{ field: 'person', suggestions: [swaardecroon] }] };
  const more = 'Show more suggestions';

  it('ends with a line that asks for the longer list, under a heading of its own', () => {
    const { options } = toSuggestions(words('swaard'), { ...found, hasMore: true });

    expect(options.at(-1)).toMatchObject({ label: more, section: 'More', pick: { do: 'more' } });
    expect(labels(words('swaard'), found)).not.toContain(more);
  });

  it('has that line after the suggestions of a field, before the tree around the best match', () => {
    const hierarchy: Hierarchy = { of: merchant, broader: [], narrower: [] };
    const response: SuggestResponse = { text: 'koop', groups: [{ field: 'profession', suggestions: [merchant] }], hierarchy, hasMore: true };

    const listed = labels(value('profession', 'koop'), response);

    expect(listed.indexOf(more)).toBe(listed.indexOf('merchant (voc)') + 1);
    expect(listed.lastIndexOf('merchant (voc)')).toBeGreaterThan(listed.indexOf(more));
  });
});

describe(toSuggestions.name, () => {
  describe('for words', () => {
    const found: SuggestResponse = { text: 'swaard', groups: [{ field: 'person', suggestions: [swaardecroon] }] };

    it('lists the word as it is first, then each group with its heading', () => {
      const { options } = toSuggestions(words('swaard'), found);

      expect(options.map(({ label, section }) => [section, label])).toEqual([
        [undefined, 'Search for the word “swaard”'],
        ['Persons', 'Hendrick Swaardecroon'],
        ['Persons', 'Any person whose name contains “swaard”'],
      ]);
    });

    it('searches with the first one, writes a pill for a record, and a field with the word for "any … whose name contains"', () => {
      const [asTyped, record, nameContains] = toSuggestions(words('swaard'), found).options;

      expect(asTyped.pick).toEqual({ do: 'search' });
      expect(record).toMatchObject({
        detail: '266 documents', type: 'person',
        pick: { do: 'pill', type: 'person', id: 'person:Person_26454', label: 'Hendrick Swaardecroon' },
      });
      expect(nameContains.pick).toEqual({ do: 'write', text: 'person:swaard ' });
    });

    it('has no list when there is nothing to pick', () => {
      expect(toSuggestions(words('xyzzy'), { text: 'xyzzy', groups: [] }).options).toEqual([]);
      expect(toSuggestions(words('s')).options).toEqual([]);
    });

    it('says "words" for more than one, and replaces only the last word when only that has suggestions', () => {
      const all = toSuggestions(words('hendrick swaa', 6), { text: 'hendrick swaa', groups: found.groups });
      const last = toSuggestions(words('peper swaard', 6), found);

      expect(all.options[0].label).toBe('Search for the words “hendrick swaa”');
      expect(all.from).toBe(6);
      expect(last.from).toBe(6 + 'peper '.length);
      expect(last.options[2].label).toBe('Any person whose name contains “swaard”');
    });

    it('offers the ways to search for persons, and "any person", for a word that names the field', () => {
      expect(labels(words('person'))).toEqual([
        'Search for the word “person”',
        'Person by name',
        'Person by occupation',
        'Person by status',
        'Person by ethno-religious appellation',
        'Any person',
      ]);
      const options = toSuggestions(words('pers')).options;
      expect(options[2].pick).toEqual({ do: 'write', text: 'profession:', thenSuggest: true });
      expect(options[5].pick).toEqual({ do: 'write', text: 'person:* ', thenSuggest: false });
    });

    it('offers a field and "any" of it by a word that starts its name, other name or label', () => {
      expect(labels(words('ship'))).toEqual(['Search for the word “ship”', 'Ship: …', 'Any ship']);
      expect(labels(words('occup'))).toContain('Occupation: …');
      // A polity is not in the text itself, so there is no "any polity"
      expect(labels(words('polity'))).toEqual(['Search for the word “polity”', 'Polity: …']);
    });

    it('says that an event is one, and writes it as a field with its name', () => {
      const [, event] = toSuggestions(words('betaling'), { text: 'betaling', groups: [{ field: 'event', suggestions: [payment] }] }).options;

      expect(event).toMatchObject({
        label: 'Event: Payment', section: 'Events', detail: '113,366 documents', note: 'Betaling · Possession, trade, finances',
        pick: { do: 'write', text: 'event:Payment ' },
      });
    });

    it('says of a static event that it is one', () => {
      const possession: FoundSuggestion = { ...payment, id: 'OwnershipStatus', label: 'Possession', also: 'Bezit', value: 'OwnershipStatus', isState: true };
      const [, event] = toSuggestions(words('bezit'), { text: 'bezit', groups: [{ field: 'event', suggestions: [possession] }] }).options;

      expect(event.note).toBe('Bezit · Possession, trade, finances · static event');
    });
  });

  describe('for the value of a field', () => {
    const found: SuggestResponse = { text: 'koopman', groups: [{ field: 'profession', suggestions: [merchant] }] };

    it('lists the value as it is typed first, then only the suggestions of that field', () => {
      const { options } = toSuggestions(value('profession', 'koopman'), found);

      expect(options.map(({ label, section }) => [section, label])).toEqual([
        [undefined, 'Search as typed'],
        ['Occupations', 'merchant (voc)'],
      ]);
      expect(options[0]).toMatchObject({ detail: 'profession:koopman', pick: { do: 'search' } });
    });

    it('shows a concept with its counts, its Dutch label and where it sits, and lets it be opened', () => {
      const [, concept] = toSuggestions(value('profession', 'koopman'), found).options;

      expect(concept).toMatchObject({
        detail: '93,013 documents · 3,403 persons',
        note: 'koopman (voc) · commerce › merchant',
        pick: { do: 'pill', type: 'profession', id: 'thesaurus:merchant', label: 'merchant (voc)' },
        opens: 'profession|thesaurus:merchant',
        parent: 'profession|thesaurus:trader',
      });
    });

    it('lists what is above and below the best match, each to pick or to open', () => {
      const hierarchy: Hierarchy = {
        of: merchant,
        broader: [{ field: 'profession', id: 'thesaurus:commerce', label: 'commerce', documents: 178411, hasNarrower: true }],
        narrower: [{ field: 'profession', id: 'thesaurus:chief', label: 'chief merchant', documents: 47189, hasNarrower: false }],
      };
      const options = toSuggestions(value('profession', 'koopman'), { ...found, hierarchy }).options.slice(2);

      // A tree around the best match, which is in it once more: there it can still be opened
      expect(options.map(({ label, section }) => [section, label])).toEqual([
        ['Where “merchant (voc)” sits', 'commerce'],
        ['Where “merchant (voc)” sits', 'merchant (voc)'],
        ['Where “merchant (voc)” sits', 'chief merchant'],
      ]);
      expect(options.map(({ opens }) => opens)).toEqual(['profession|thesaurus:commerce', 'profession|thesaurus:merchant', undefined]);
      expect(options.map(({ isCurrent }) => isCurrent)).toEqual([undefined, true, undefined]);
    });

    it('says what "as typed" finds for a name, and keeps two words as they are typed', () => {
      const persons = (text: string) => toSuggestions(value('person', text), { text, groups: [{ field: 'person', suggestions: [swaardecroon] }] });

      expect(persons('swaa').options[0].label).toBe('Any person whose name contains “swaa”');
      expect(persons('hendrick swaa').options[0].label).toBe('Search as typed');
    });

    it('offers the ways to search for persons after `person:`, without the one that is written', () => {
      expect(labels(value('person', ''))).toEqual([
        'Type a value for “person:”',
        'Person by occupation', 'Person by status', 'Person by ethno-religious appellation', 'Any person',
      ]);
    });

    it('keeps the query as it is typed on the first line, so that Enter writes nothing else', () => {
      for (const typing of [value('person', ''), value('person', 'swaa'), value('event', ''), words('person')]) {
        expect(toSuggestions(typing, { text: typing.text, groups: [{ field: 'person', suggestions: [swaardecroon] }] }).options[0].pick)
          .toEqual({ do: 'search' });
      }
    });

    it('has no list after a field without suggestions, and no "any" of it', () => {
      expect(toSuggestions(value('year', '')).options).toEqual([]);
      expect(toSuggestions(value('translation', '')).options).toEqual([]);
      expect(toSuggestions(value('inventory', '12')).options).toEqual([]);
    });

    it('marks a concept that only the thesaurus has, and shows only persons when no document has it', () => {
      const detail = (suggestion: Partial<FoundSuggestion>) =>
        toSuggestions(value('concept', 'binna'), { text: 'binna', groups: [{ field: 'concept', suggestions: [{ field: 'concept', id: 'thesaurus:x', label: 'binna', ...suggestion }] }] })
          .options[1].detail;

      expect(detail({ documents: 0, persons: 0, thesaurusOnly: true })).toBe('thesaurus only');
      expect(detail({ documents: 0, persons: 14000 })).toBe('14,000 persons');
      expect(detail({ documents: 1 })).toBe('1 document');
      expect(detail({ documents: 0 })).toBe('0 documents');
    });

    it('shows at most two of the places of a concept', () => {
      const path = (label: string) => [{ id: `thesaurus:${label}`, label }];
      const [, concept] = toSuggestions(value('profession', 'kapitein'), {
        text: 'kapitein',
        groups: [{ field: 'profession', suggestions: [{ ...merchant, also: undefined, paths: [path('rank'), path('maritime'), path('military')] }] }],
      }).options;

      expect(concept.note).toBe('rank · maritime · +1 more');
    });

    it('has no list for a value without suggestions, or for a field that is none', () => {
      expect(toSuggestions(value('person', 'xyzzy'), { text: 'xyzzy', groups: [] }).options).toEqual([]);
      expect(toSuggestions(value('nofield', 'x')).options).toEqual([]);
    });
  });
});

describe('after NOT IN', () => {
  const container = (text: string): Typing => ({ kind: 'container', text, from: 15, to: 15 + text.length });

  it('lists the kinds of annotation of the text, once each, without asking the server', () => {
    const { options } = toSuggestions(container(''));

    expect(toSuggestRequest(container('pla'))).toBeUndefined();
    expect(options.map(({ label }) => label)).toEqual([
      'Pick what the text is not tagged as', 'Person', 'Place', 'Origin', 'Ship', 'Organisation', 'Voyage', 'Event',
    ]);
    expect(options[0].pick).toEqual({ do: 'search' });
    expect(options[2]).toMatchObject({ detail: 'NOT IN place', type: 'place', pick: { do: 'write', text: 'place ' } });
  });

  it('keeps the kinds whose name starts with what is typed, and has no list when none does', () => {
    expect(labels(container('p'))).toEqual(['Search as typed', 'Person', 'Place']);
    expect(labels(container('org'))).toEqual(['Search as typed', 'Organisation']);
    expect(labels(container('year'))).toEqual([]);
  });
});

describe(toOpenedSuggestions.name, () => {
  const hierarchy: Hierarchy = {
    of: merchant,
    broader: [{ field: 'profession', id: 'thesaurus:commerce', label: 'commerce', documents: 178411, hasNarrower: true }],
    narrower: [{ field: 'profession', id: 'thesaurus:chief', label: 'chief merchant', documents: 47189, hasNarrower: true }],
  };

  it('lists what is above, the concept itself and what is below as one tree, under one heading', () => {
    const { options } = toOpenedSuggestions(hierarchy);

    expect(options.map(({ label }) => label)).toEqual(['commerce', 'merchant (voc)', 'chief merchant']);
    expect(new Set(options.map(({ section }) => section))).toEqual(new Set(['Where “merchant (voc)” sits']));
    expect(options.map(({ isCurrent }) => isCurrent)).toEqual([undefined, true, undefined]);
  });

  it('indents each line by how deep it sits: a concept under the ones above it, and what is below it one step further', () => {
    const trader: FoundSuggestion = {
      field: 'profession', id: 'thesaurus:trader', label: 'merchant', paths: [[{ id: 'thesaurus:commerce', label: 'commerce' }]], hasNarrower: true,
    };
    const { options } = toOpenedSuggestions({ ...hierarchy, broader: [...hierarchy.broader, trader] });

    expect(options.map(({ label, depth }) => [label, depth])).toEqual([
      ['commerce', 0], ['merchant', 1], ['merchant (voc)', 2], ['chief merchant', 3],
    ]);
  });

  it('puts the path that a concept is shown under right above it, after its other paths', () => {
    const rank: FoundSuggestion = { field: 'profession', id: 'thesaurus:rank', label: 'rank', paths: [[]], hasNarrower: true };
    const captain: FoundSuggestion = {
      ...merchant, id: 'thesaurus:captain', label: 'captain',
      paths: [[{ id: 'thesaurus:commerce', label: 'commerce' }], [{ id: 'thesaurus:rank', label: 'rank' }]],
    };
    const { options } = toOpenedSuggestions({ of: captain, broader: [...hierarchy.broader, rank], narrower: [] });

    expect(options.map(({ label, depth }) => [label, depth])).toEqual([['rank', 0], ['commerce', 0], ['captain', 1]]);
  });

  it('keeps every line under the one it sits in, when two paths of a concept start at the same top', () => {
    const node = (id: string) => ({ id: `thesaurus:${id}`, label: id });
    const above = (id: string, ...path: string[]): FoundSuggestion =>
      ({ field: 'profession', id: `thesaurus:${id}`, label: id, paths: [path.map(node)], hasNarrower: true });
    const sailor: FoundSuggestion = {
      ...merchant, id: 'thesaurus:sailor', label: 'sailor',
      paths: [['occupations', 'maritime'].map(node), ['occupations', 'military'].map(node), ['rank'].map(node)],
    };
    const broader = [above('occupations'), above('maritime', 'occupations'), above('military', 'occupations'), above('rank')];

    const { options } = toOpenedSuggestions({ of: sailor, broader, narrower: [above('boatswain', 'occupations', 'maritime', 'sailor')] });

    expect(options.map(({ label, depth }) => [label, depth])).toEqual([
      ['rank', 0], ['occupations', 0], ['military', 1], ['maritime', 1], ['sailor', 2], ['boatswain', 3],
    ]);
  });

  it('moves a line up a level when the concept above it has no line of its own', () => {
    const trader: FoundSuggestion = { field: 'profession', id: 'thesaurus:trader', label: 'merchant', hasNarrower: true };
    // `commerce`, the top of the path, is not among the concepts to pick
    const { options } = toOpenedSuggestions({ ...hierarchy, broader: [trader] });

    expect(options.map(({ label, depth }) => [label, depth])).toEqual([['merchant', 0], ['merchant (voc)', 1], ['chief merchant', 2]]);
  });

  it('leaves the path out of the note of a line: the tree shows it', () => {
    const { options } = toOpenedSuggestions(hierarchy);

    expect(options[1].note).toBe('koopman (voc)');
  });

  it('goes up a level from every line, and down from what has something below it', () => {
    const { options } = toOpenedSuggestions(hierarchy);

    expect(options.map(({ parent }) => parent)).toEqual(Array(3).fill('profession|thesaurus:trader'));
    expect(options.map(({ opens }) => opens)).toEqual(['profession|thesaurus:commerce', undefined, 'profession|thesaurus:chief']);
  });

  it('goes back to the list for what is typed from a concept at the top', () => {
    const { options } = toOpenedSuggestions({ of: { ...merchant, paths: [] }, broader: [], narrower: [] });

    expect(options).toHaveLength(1);
    expect(options[0]).toMatchObject({ label: 'merchant (voc)', parent: '' });
  });

  it('has no list when the concept is not known', () => {
    expect(toOpenedSuggestions(undefined).options).toEqual([]);
  });
});

describe(toOpenKey.name, () => {
  it('is read back, also for an id with a bar or a colon', () => {
    expect(fromOpenKey(toOpenKey('event', 'category:possession'))).toEqual({ field: 'event', id: 'category:possession' });
    expect(fromOpenKey(toOpenKey('title', 'a|b'))).toEqual({ field: 'title', id: 'a|b' });
  });
});
