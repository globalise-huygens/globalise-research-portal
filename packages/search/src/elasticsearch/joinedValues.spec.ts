import { describe, expect, it } from 'vitest';
import { countParts, hasPart } from './joinedValues';

describe(hasPart.name, () => {
  const toRegex = (...args: Parameters<typeof hasPart>) => (hasPart(...args) as { regexp: Record<string, { value: string }> }).regexp.settlement.value;
  // As the index matches it: the whole value, regardless of case
  const matches = (regex: string, value: string) => new RegExp(`^(?:${regex})$`, 'i').test(value);

  it('finds a value alone, and as the first, the last or a middle part of a joined value', () => {
    expect(hasPart('settlement', 'Jambi', ',')).toEqual({
      regexp: { settlement: { value: '(.*,)?Jambi(,.*)?', case_insensitive: true } },
    });
    const regex = toRegex('settlement', 'Jambi', ',');

    expect(['Jambi', 'jambi,Batavia', 'Batavia,Jambi', 'Batavia,Jambi,Surat'].filter((value) => !matches(regex, value))).toEqual([]);
    expect(['Jambiri', 'Batavia,Jambiri', 'NieuwJambi,Batavia', ''].filter((value) => matches(regex, value))).toEqual([]);
  });

  it('takes the signs of a value as they are', () => {
    expect(toRegex('settlement', 'Java\'s (Noord-) Oostkust', ',')).toBe('(.*,)?Java\'s \\(Noord-\\) Oostkust(,.*)?');
    expect(toRegex('settlement', 'Java*s', ',')).toBe('(.*,)?Java\\*s(,.*)?');
  });

  it('keeps the wildcards of a pattern within one part: b*n is Bengalen, and not Batavia,Ceylon', () => {
    const regex = toRegex('settlement', 'b*n', ',', { isPattern: true });

    expect(regex).toBe('(.*,)?b[^,]*n(,.*)?');
    expect(['Bengalen', 'Banjarmasin', 'Batavia,Bengalen', 'Bengalen,Surat', 'Ambon,Banjarmasin,Surat'].filter((value) => !matches(regex, value))).toEqual([]);
    expect(['Batavia,Ceylon', 'Batavia,Japan', 'Batavia,Ambon', 'Bantam,Batavia'].filter((value) => matches(regex, value))).toEqual([]);
  });

  it('reads a pattern as a wildcard pattern: one letter for a ?, a sign after a backslash as that sign', () => {
    expect(toRegex('settlement', 'java*', ',', { isPattern: true })).toBe('(.*,)?java[^,]*(,.*)?');
    expect(toRegex('settlement', '?anda', ',', { isPattern: true })).toBe('(.*,)?[^,]anda(,.*)?');
    // A backslash at the end has no sign after it: left out
    expect(toRegex('settlement', 'a\\*b.c\\', ',', { isPattern: true })).toBe('(.*,)?a\\*b\\.c(,.*)?');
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
