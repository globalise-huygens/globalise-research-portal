import { describe, expect, it, vi } from 'vitest';
import type { Client } from '@elastic/elasticsearch';
import findRecords from './recordSuggestions.server';

describe(findRecords.name, () => {
  // An Elasticsearch with these records, of which the n-th is found in the n-th number of documents
  function fakeElastic(records: { id: string; label?: string; title: string[] }[], totals: number[]) {
    return {
      search: vi.fn(() => Promise.resolve({ hits: { hits: records.map(({ id, ...source }) => ({ _id: id, _source: source })) } })),
      msearch: vi.fn(() => Promise.resolve({ responses: totals.map((value) => ({ hits: { total: { value } } })) })),
    } as unknown as Client;
  }

  it('puts the record that is found in the most documents first, and keeps as many as asked', async () => {
    const elastic = fakeElastic([
      { id: 'ship:1', label: 'Zeehond', title: ['Zeehond'] },
      { id: 'ship:2', label: 'Zeepaard', title: ['Zeepaard', 'Het Zeepaart'] },
      { id: 'ship:3', label: 'Zeeland', title: ['Zeeland'] },
    ], [48, 1022, 0]);

    const found = await findRecords(elastic, 'ship', 'ship-objects', 'zee', 2);

    expect(found.map(({ id, label, documents }) => [id, label, documents])).toEqual([
      ['ship:2', 'Zeepaard', 1022],
      ['ship:1', 'Zeehond', 48],
    ]);
  });

  it('shows the name that matched next to a label that does not show it', async () => {
    const elastic = fakeElastic([{ id: 'place:GLOB_661', label: 'Persia', title: ['Persia', 'Perzië'] }], [29729]);

    const [persia] = await findRecords(elastic, 'place', 'place-objects', 'perzië', 3);

    expect(persia).toMatchObject({ label: 'Persia', also: 'Perzië', documents: 29729 });
  });

  it('tells records with the same name apart by their id', async () => {
    const elastic = fakeElastic([
      { id: 'ship:DAS_1755', label: 'Zeelandia', title: ['Zeelandia'] },
      { id: 'ship:DAS_1756', label: 'Zeelandia', title: ['Zeelandia'] },
    ], [12, 12]);

    const found = await findRecords(elastic, 'ship', 'ship-objects', 'zeelandia', 3);

    expect(found.map(({ also }) => also)).toEqual(['DAS_1755', 'DAS_1756']);
  });
});
