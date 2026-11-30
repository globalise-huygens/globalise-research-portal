import { useId, useState } from 'react';
import type { LinkedArtNode } from '@globalise/common';
import { ObjectCardPanel, ReferencePanelHeader, ReferencePanelItem, ReferencePanelList } from '@globalise/design';
import { Button } from 'react-aria-components';
import { useInfiniteQuery } from '@tanstack/react-query';
import {
  getEntityReferences,
  loadEntityReferencePage,
  nextEntityReferencePage,
  referenceCollectionUrl,
  referenceUri,
} from './EntityReferenceModel.ts';
import { EntityReferenceItem } from './EntityReferenceItem.tsx';
import './EntityReferencePanel.css';

const batchSize = 12;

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
  const [visibleCount, setVisibleCount] = useState(batchSize);
  const query = useInfiniteQuery({
    queryKey: ['entity-reference-pages', uri],
    initialPageParam: referenceCollectionUrl(uri),
    queryFn: ({ pageParam, signal }) => loadEntityReferencePage(pageParam, signal),
    getNextPageParam: nextEntityReferencePage,
    staleTime: Infinity,
    retry: false,
  });
  const items = [...new Map(query.data?.pages.flatMap((page) =>
    page.items.map((item) => [referenceUri(item), item] as const)) ?? []).values()];
  const total = query.data?.pages[0].total;
  const count = total ?? (!query.hasNextPage && query.data ? items.length : undefined);
  const canShowMore = visibleCount < items.length;
  const canLoadMore = canShowMore || query.hasNextPage;
  const visible = items.slice(0, visibleCount);

  async function loadMore() {
    if (!canShowMore && query.hasNextPage) {
      const result = await query.fetchNextPage();
      if (result.isError) {
        return;
      }
    }
    setVisibleCount((current) => current + batchSize);
  }

  return <section className="reference-panel" aria-labelledby={headingId} aria-busy={query.isFetching}>
    <ReferencePanelHeader headingId={headingId} title={`References${count === undefined ? '' : ` (${count.toLocaleString('en-GB')})`}`} />
    {query.isPending && <p className="reference-state" role="status">Loading references…</p>}
    {query.isError && <div className="reference-state" role="status">
      <p>Could not load {items.length ? 'more references' : 'references'}.</p>
      <Button className="load-more" onPress={() => {
        if (items.length) {
          void loadMore();
        } else {
          void query.refetch();
        }
      }}>Try again</Button>
      {' · '}<a href={referenceCollectionUrl(uri)} target="_blank" rel="noreferrer">Open reference data</a>
    </div>}
    {!query.isPending && !query.isError && !items.length && <p className="reference-state">
      No corpus mentions found. <a href={referenceCollectionUrl(uri)}>Open reference data</a>
    </p>}
    <ReferencePanelList>
      {visible.map((pointer) => <EntityReferenceItem key={referenceUri(pointer)} pointer={pointer} />)}
    </ReferencePanelList>
    {canLoadMore && <div className="reference-load-more">
      <Button className="load-more" isDisabled={query.isFetchingNextPage} onPress={() => { void loadMore(); }}>
        {query.isFetchingNextPage ? 'Loading…' : 'Load more references'}
      </Button>
      <span className="load-more-count" role="status">
        {visible.length} shown{count === undefined ? '' : ` of ${count.toLocaleString('en-GB')}`}
      </span>
    </div>}
  </section>;
}
