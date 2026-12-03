import type { ReactNode } from 'react';
import type { LinkedArtNode } from '@globalise/common';
import type { EntityPreviewCardData } from '@globalise/design';
import { getResourcePreview, RelationLink } from '@globalise/object-card';

/**
 * What the card of a record shows: its preview once the record is read, and until then, or when
 * it can't be read, its name
 */
export function toRecordCard(
  uri: string,
  label: string,
  resource: LinkedArtNode | null | undefined,
  isPending: boolean,
): EntityPreviewCardData {
  if (resource) {
    return getResourcePreview(resource, uri, renderRelations);
  }
  const details = isPending ? 'Loading…' : 'The details could not be loaded.';
  return { type: 'entity', title: label, properties: [{ label: 'Details', value: details }] };
}

// The concepts above a concept and its scheme, as links with a card of their own
function renderRelations(nodes: LinkedArtNode[]): ReactNode {
  return nodes.map((node, index) => (
    <span key={node.id ?? index}>
      {index > 0 && ', '}
      <RelationLink node={node}/>
    </span>
  ));
}
