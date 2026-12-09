import { expect, it, vi } from 'vitest';
import { fetchJson } from '@globalise/common';
import { eventHighlightKey, eventVocabulary, loadEventHighlightCategories } from './eventHighlightCategories';

vi.mock('@globalise/common', () => ({ fetchJson: vi.fn() }));

it('loads the class hierarchy and keeps broad classes selectable', async () => {
  vi.mocked(fetchJson).mockResolvedValue({ '@graph': [
    { '@id': `${eventVocabulary}Action`, '@type': 'owl:Class', 'rdfs:label': 'Action' },
    { '@id': `${eventVocabulary}Giving`, '@type': 'owl:Class', 'rdfs:label': 'Giving',
      'rdfs:subClassOf': { '@id': `${eventVocabulary}Action` } },
    { '@id': 'https://example.org/Other', '@type': 'owl:Class' },
  ] });
  const categories = await loadEventHighlightCategories();
  expect(categories).toHaveLength(1);
  expect(categories[0].label).toBe('Action');
  expect(categories[0].subcategories?.map(({ id }) => id)).toEqual([
    eventHighlightKey(`${eventVocabulary}Action`), eventHighlightKey(`${eventVocabulary}Giving`),
  ]);
});
