import { useId, useMemo } from 'react';
import type { LinkedArtNode } from '@globalise/common';
import { ObjectCardPanel, ReferencePanelHeader, ReferencePanelItem } from '@globalise/design';
import { Button } from 'react-aria-components';
import { useInfiniteQuery } from '@tanstack/react-query';
import {
  getEntityReferences,
  loadEntityReferencePage,
  nextEntityReferencePage,
  referenceCollectionUrl,
  referenceUri,
} from './EntityReferenceModel.ts';
import { EntityReferenceList } from './EntityReferenceList.tsx';
import './EntityReferencePanel.css';

export function EntityReferencePanel({ entity }: { entity: LinkedArtNode }) {
  const references = getEntityReferences(entity);
  return <ObjectCardPanel side="right" className="entity-reference-panel">
    {!references.length && <section className="reference-panel">
      <ReferencePanelHeader title="References" />
      <p className="reference-state">No corpus references recorded.</p>
    </section>}
    {references.map((reference) => reference.collection
      ? <EntityReferenceCollection key={reference.uri} uri={reference.uri} />
      : <section key={reference.uri} className="reference-panel">
        <ReferencePanelHeader title="Reference" />
        <ReferencePanelItem title="Source reference" href={reference.uri}
          hrefType="external" uri={reference.uri} />
      </section>)}
  </ObjectCardPanel>;
}

function EntityReferenceCollection({ uri }: { uri: string }) {
  const headingId = useId();
  const query = useInfiniteQuery({
    queryKey: ['entity-reference-pages', uri],
    initialPageParam: referenceCollectionUrl(uri),
    queryFn: ({ pageParam, signal }) => loadEntityReferencePage(pageParam, signal),
    getNextPageParam: nextEntityReferencePage,
    staleTime: Infinity,
    retry: false,
  });
  const items = useMemo(() => [...new Map(query.data?.pages.flatMap((page) =>
    page.items.map((item) => [referenceUri(item), item] as const)) ?? []).values()], [query.data]);
  const total = query.data?.pages[0].total;
  const count = total ?? (!query.hasNextPage && query.data ? items.length : undefined);
  function loadNextPage() {
    if (query.hasNextPage && !query.isFetching && !query.isError) {
      void query.fetchNextPage();
    }
  }

  return <section className="reference-panel" aria-labelledby={headingId} aria-busy={query.isFetching}>
    <ReferencePanelHeader headingId={headingId} title={`References${count === undefined ? '' : ` (${count.toLocaleString('en-GB')})`}`} />
    {query.isPending && <p className="reference-state" role="status">Loading references…</p>}
    {query.isError && <div className="reference-state" role="status">
      <p>Could not load {items.length ? 'more references' : 'references'}.</p>
      <Button className="load-more" onPress={() => {
        if (items.length) {
          void query.fetchNextPage();
        } else {
          void query.refetch();
        }
      }}>Try again</Button>
      {' · '}<a href={referenceCollectionUrl(uri)} target="_blank" rel="noreferrer">Open reference data</a>
    </div>}
    {!query.isPending && !query.isError && !items.length && <p className="reference-state">
      Not found in the transcriptions. <a href={referenceCollectionUrl(uri)}>Open reference data</a>
    </p>}
    <EntityReferenceList items={items} loadNextPage={loadNextPage} />
    {query.isFetchingNextPage && <p className="reference-state" role="status">Loading more references…</p>}
  </section>;
}
