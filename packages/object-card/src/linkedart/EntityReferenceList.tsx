import { useEffect, useRef, useState } from 'react';
import { Virtuoso } from 'react-virtuoso';
import { EntityReferenceItem } from './EntityReferenceItem.tsx';
import { referenceUri, type ReferenceResource } from './EntityReferenceModel.ts';

/** Use the containing panel on desktop and the page's scroll container on mobile. */
function scrollContainer(element: HTMLElement): HTMLElement {
  let parent = element.parentElement;
  while (parent) {
    if (/(auto|scroll)/u.test(getComputedStyle(parent).overflowY)) {
      return parent;
    }
    parent = parent.parentElement;
  }
  return document.documentElement;
}

export function EntityReferenceList({ items, loadNextPage }: {
  items: ReferenceResource[];
  loadNextPage: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [parent, setParent] = useState<HTMLElement>();
  useEffect(() => {
    const update = () => {
      if (ref.current) {
        setParent(scrollContainer(ref.current));
      }
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return <div ref={ref} className="reference-virtual-list">
    {parent && <Virtuoso
      customScrollParent={parent}
      data={items}
      defaultItemHeight={144}
      increaseViewportBy={160}
      computeItemKey={(_, pointer) => referenceUri(pointer) ?? ''}
      itemContent={(_, pointer) => <EntityReferenceItem pointer={pointer} />}
      endReached={loadNextPage}
    />}
  </div>;
}
