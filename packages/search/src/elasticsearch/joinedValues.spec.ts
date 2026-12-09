import { describe, expect, it } from 'vitest';
import { countParts, hasPart } from './joinedValues';

describe(hasPart.name, () => {
  it('finds a value alone, and as the first, the last or a middle part of a joined value', () => {
    expect(hasPart('settlement', 'Jambi', ',')).toEqual({
      bool: {
        should: [
          { term: { settlement: { value: 'Jambi', case_insensitive: true } } },
          { wildcard: { settlement: { value: 'Jambi,*', case_insensitive: true } } },
          { wildcard: { settlement: { value: '*,Jambi', case_insensitive: true } } },
          { wildcard: { settlement: { value: '*,Jambi,*', case_insensitive: true } } },
        ],
        minimum_should_match: 1,
      },
    });
  });

  it('takes the signs of a value as they are, and those of a pattern as wildcards', () => {
    const patterns = (query: unknown) => JSON.stringify(query);

    expect(patterns(hasPart('settlement', 'Java*s', ','))).toContain('"Java\\\\*s,*"');
    expect(patterns(hasPart('settlement', 'java*', ',', { isPattern: true }))).toContain('"*,java*"');
  });
});

describe(countParts.name, () => {
  it('counts a part with every joined value that it is in, and a part that is named twice once', () => {
    const counted = [
      { value: 'Batavia', count: 100 }, { value: 'Batavia,Surat', count: 5 }, { value: 'Surat,Batavia', count: 2 },
      { value: 'Jambi', count: 7 }, { value: 'Jambi,Jambi', count: 1 }, { value: '', count: 50 },
    ];

    expect(countParts(counted, ',')).toEqual([
      { value: 'Batavia', count: 107 }, { value: 'Surat', count: 7 }, { value: 'Jambi', count: 8 },
    ]);
  });
});
