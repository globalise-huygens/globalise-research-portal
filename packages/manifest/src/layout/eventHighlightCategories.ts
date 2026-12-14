import { fetchJson, getJsonUrl, getValue } from '@globalise/common';
import { getEventClassCategory } from '@globalise/common/annotation';
import { createObjectCardPath, thesaurusBase } from '@globalise/common/uri';
import { IconEvents } from '@globalise/design';
import {
  getConceptLabel,
  matchUri,
  type SkosConcept,
} from '@globalise/object-card';
import { createElement } from 'react';
import type { EntityHighlightCategory } from './EntityHighlightMenu';

const eventCategoriesUri = `${thesaurusBase}cea4641a-0186-429a-8350-c8d1e101a142`;

export async function loadEventHighlightCategories(
  signal?: AbortSignal,
): Promise<EntityHighlightCategory[]> {
  const categories = await loadEventCategoryConcepts(signal);
  return categories.map((concept): EntityHighlightCategory => {
    const label = getConceptLabel(concept);
    const definition = getValue(concept.definition);
    return {
      id: concept.id,
      label,
      family: 'event',
      icon: createElement(IconEvents, { 'aria-hidden': true }),
      subcategories: (concept.narrowMatch ?? []).map((match) => {
        const uri = matchUri(match);
        const id = getEventClassCategory(uri);
        const label = typeof match === 'string' ? undefined : match._label;
        return {
          id,
          highlightKey: id,
          label: label ?? uri.slice(uri.lastIndexOf('/') + 1),
          family: 'event',
          icon: createElement(IconEvents, { 'aria-hidden': true }),
        };
      }),
      previewCard: {
        type: 'event',
        title: label,
        icon: createElement(IconEvents, { 'aria-hidden': true }),
        openFullCardHref: createObjectCardPath(concept.id) ?? undefined,
        openFullCardLabel: 'Open event category concept',
        properties: definition
          ? [{ label: 'Definition', value: definition }] : [],
      },
    };
  });
}

async function loadEventCategoryConcepts(signal?: AbortSignal) {
  const root = await fetchJson<SkosConcept>(getJsonUrl(eventCategoriesUri), {
    signal,
  });
  return Promise.all((root.narrower ?? []).map(({ id }) =>
    fetchJson<SkosConcept>(getJsonUrl(id), { signal })));
}
