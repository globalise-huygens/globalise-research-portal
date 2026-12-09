export type Facet = {
  key: string,
  label: string,
  type: 'hierarchy' | 'range' | 'list',
};

export const facets = [
  {
    key: 'date',
    label: 'Date',
    type: 'range',
  }, {
    key: 'ead',
    label: 'Archive',
    type: 'hierarchy',
  }, {
    key: 'document_type',
    label: 'Document type',
    type: 'hierarchy',
  }, {
    key: 'settlement',
    label: 'Settlement',
    type: 'list',
  }, {
    key: 'language',
    label: 'Language',
    type: 'list',
  },
] as const satisfies readonly Facet[];

export type FacetKey = typeof facets[number]['key'];
