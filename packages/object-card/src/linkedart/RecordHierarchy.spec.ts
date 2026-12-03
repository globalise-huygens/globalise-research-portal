import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, it } from 'vitest';
import { RecordHierarchy } from './RecordHierarchy.tsx';

it('shows recorded data while requests are pending, including records without an ID', () => {
  const client = new QueryClient();
  const markup = renderToStaticMarkup(createElement(QueryClientProvider, { client },
    createElement(RecordHierarchy, {
      records: [
        { type: 'Sovereignty', _label: 'Anonymous reign' },
        { type: 'Sovereignty', id: 'https://example.org/reign', _label: 'Recorded reign' },
      ],
      renderRecord: (record) => createElement('span', null, record._label),
    })));
  expect(markup).toContain('Anonymous reign');
  expect(markup).toContain('Recorded reign');
  client.clear();
});
