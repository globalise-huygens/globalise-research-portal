import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ReferencePanelItem } from '@globalise/design';
import { annotationPageUrl, loadAnnotationPage, type ReferenceResource } from './EntityReferenceModel.ts';
import { getEntityReferenceItem } from './EntityReferenceItemModel.ts';

export function EntityReferenceItem({ pointer }: { pointer: ReferenceResource }) {
  const ref = useRef<HTMLDivElement>(null);
  const [imageState, setImageState] = useState<'default' | 'fallback' | 'failed'>('default');
  const [visible, setVisible] = useState(false);
  const fallback = getEntityReferenceItem(pointer);
  const pageUrl = annotationPageUrl(fallback.uri);
  useEffect(() => {
    const target = ref.current;
    if (!target) {
      return;
    }
    if (!('IntersectionObserver' in window)) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: '160px' });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);
  const { data, isError } = useQuery({
    queryKey: ['entity-reference-annotation-page', pageUrl],
    queryFn: ({ signal }) => loadAnnotationPage(pageUrl, signal),
    enabled: visible && !pointer.target,
    staleTime: Infinity,
    retry: false,
  });
  const annotation = data?.get(new URL(fallback.uri).hash);
  const item = getEntityReferenceItem(pointer, annotation ?? pointer);
  return <div ref={ref}>
    <ReferencePanelItem
      title={item.title}
      metadata={item.metadata}
      thumbnail={item.thumbnail && imageState !== 'failed' && <img
        src={imageState === 'fallback' ? item.thumbnail.replace('/full/320,/', '/full/!320,240/') : item.thumbnail} alt="" loading="lazy" decoding="async" width={160} height={120}
        onError={() => setImageState((current) => current === 'default' ? 'fallback' : 'failed')}
      />}
      snippet={item.quote && <>
        {item.quote.prefix}<mark>{item.quote.exact}</mark>{item.quote.suffix}
      </>}
      href={item.href}
      hrefType={item.internal ? 'internal' : 'external'}
      hrefLabel={`Open source scan: ${item.metadata ?? item.title}`}
      uri={item.uri}
      copyLabel="Copy corpus mention URI"
    />
    {isError && <p className="reference-detail-note">Preview unavailable. The source link is still available.</p>}
  </div>;
}
