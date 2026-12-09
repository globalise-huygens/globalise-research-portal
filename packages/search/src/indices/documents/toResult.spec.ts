import { describe, expect, it } from 'vitest';
import { toDocumentResult } from './toResult';

const source = {
  identifier: 'NL-HaNA_1.04.02_1557_0123-0138',
  name: 'NL-HaNA_1.04.02_1557_0123-0138',
  title: 'Vertoogh ofte beright van den gouverneur Vosburgh.',
  settlement: 'Malakka',
  scanCount: 16,
  archiveDescription: 'NL-HaNA 1.04.02 • Deel I Heren Zeventien en kamer Amsterdam • 1557 1695 IIIII. Vijftiende boek',
  dateBegin: '1694-02-11',
  dateEnd: '1694-02-11',
};
const hit = (changes: object = {}, highlight?: Record<string, string[]>) =>
  ({ _index: 'documents', _id: '1', _source: { ...source, ...changes }, highlight });

describe(toDocumentResult.name, () => {
  it('shows a document with its date, its number of scans and where it was sent from', () => {
    expect(toDocumentResult(hit())).toMatchObject({
      id: source.identifier,
      type: 'document',
      title: source.title,
      period: ['11 Feb 1694'],
      subline: ['16 scans', 'Malakka'],
      settlements: ['Malakka'],
      name: source.name,
    });
  });

  it('shows each settlement of a document that was sent from more than one, which the index joins', () => {
    expect(toDocumentResult(hit({ settlement: 'Batavia,Surat' }))).toMatchObject({
      subline: ['16 scans', 'Batavia', 'Surat'],
      settlements: ['Batavia', 'Surat'],
    });
    expect(toDocumentResult(hit({ settlement: 'Jambi, Jambi,' })).settlements).toEqual(['Jambi']);
  });

  it('shows where it is in the archive, level by level', () => {
    expect(toDocumentResult(hit()).archive)
      .toEqual(['NL-HaNA 1.04.02', 'Deel I Heren Zeventien en kamer Amsterdam', '1557 1695 IIIII. Vijftiende boek']);
  });

  it('shows the year of a document that is dated to a year', () => {
    expect(toDocumentResult(hit({ dateBegin: '1736-01-01', dateEnd: '1736-12-31' })).period).toEqual(['1736']);
  });

  it('leaves out what a document does not have', () => {
    const result = toDocumentResult(hit({ settlement: '', scanCount: undefined, archiveDescription: undefined, dateBegin: undefined, dateEnd: undefined }));

    expect(result).toMatchObject({ period: [], subline: [], archive: [], shownSnippets: 0 });
    expect(result.settlements).toBeUndefined();
  });

  it('counts one scan as one', () => {
    expect(toDocumentResult(hit({ scanCount: 1 })).subline).toEqual(['1 scan', 'Malakka']);
  });

  it('says how many snippets it will show: as many as its text has, three at most', () => {
    const snippets = (count: number) => Array.from({ length: count }, (_, at) => `snippet ${at + 1}`);

    expect(toDocumentResult(hit()).shownSnippets).toBe(0);
    expect(toDocumentResult(hit({}, { annotatedText: snippets(2) })).shownSnippets).toBe(2);
    expect(toDocumentResult(hit({}, { annotatedText: snippets(3) })).shownSnippets).toBe(3);
  });

  it('counts the snippets of its translation too', () => {
    expect(toDocumentResult(hit({}, { translation: ['pepper'] })).shownSnippets).toBe(1);
    expect(toDocumentResult(hit({}, { translation: ['pepper', 'cloves'], annotatedText: ['Batavia', 'Banda'] })).shownSnippets).toBe(3);
  });
});
