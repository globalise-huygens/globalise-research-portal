import type { ReactNode } from 'react';
import type { LinkedArtNode } from '@globalise/common';
import { createObjectCardPath } from '@globalise/common/uri';
import type { EntityPreviewCardData } from '@globalise/design';
import { getResourcePreview, RelationLink, RelationValue } from '@globalise/object-card';

/**
 * What the card of a record shows: its preview once the record is read, and until then, or when
 * it can't be read, its name. `plainRelations`: what the record names has no card of its own, for
 * a card that nothing else can be opened from.
 */
export function toRecordCard(
  uri: string,
  label: string,
  resource: LinkedArtNode | null | undefined,
  isPending: boolean,
  { plainRelations = false } = {},
): EntityPreviewCardData {
  if (resource) {
    return getResourcePreview(resource, uri, (nodes) => renderRelations(nodes, plainRelations));
  }
  const details = isPending ? 'Loading…' : 'The details could not be loaded.';
  return { type: 'entity', title: label, properties: [{ label: 'Details', value: details }] };
}

// The concepts above a concept and its scheme, as links: with a card of their own, or plain
function renderRelations(nodes: LinkedArtNode[], isPlain: boolean): ReactNode {
  return nodes.map((node, index) => (
    <span key={node.id ?? index}>
      {index > 0 && ', '}
      {isPlain ? toPlainLink(node) : <RelationLink node={node}/>}
    </span>
  ));
}

function toPlainLink(node: LinkedArtNode): ReactNode {
  const path = node.id ? createObjectCardPath(node.id) : null;
  const name = <RelationValue node={node}/>;
  return path ? <a href={path}>{name}</a> : name;
}
