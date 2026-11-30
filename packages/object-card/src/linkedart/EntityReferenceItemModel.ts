import { asArray, getValue } from '@globalise/common';
import { parseCanvasId } from '@globalise/common/uri';
import { toCanvasHref } from '@globalise/router';
import { referenceHasType, referenceResource, referenceUri, type ReferenceResource } from './EntityReferenceModel.ts';

export type ReferenceQuote = { prefix: string; exact: string; suffix: string };
export type EntityReferenceItem = {
  uri: string;
  title: string;
  metadata?: string;
  href: string;
  internal: boolean;
  thumbnail?: string;
  quote?: ReferenceQuote;
};

export function getEntityReferenceItem(pointer: ReferenceResource, annotation = pointer): EntityReferenceItem {
  const uri = referenceUri(pointer) ?? '';
  const targets = asArray(annotation.target).flatMap((value) => {
    const target = referenceResource(value);
    return target ? [target] : [];
  });
  const sources = targets.flatMap((target) => {
    const source = referenceResource(target.source);
    return source ? [source] : [];
  });
  const canvas = [...asArray(pointer.partOf), ...sources].map(referenceResource)
    .find((value) => value && referenceHasType(value, 'Canvas'));
  const canvasUri = referenceUri(canvas);
  const scan = canvasUri ? parseCanvasId(canvasUri) : undefined;
  const selectors = targets.flatMap((target) => asArray(target.selector)).map(referenceResource);
  const quote = selectors.find((selector) => selector?.type === 'TextQuoteSelector' && getValue(selector.exact));
  const exact = quote ? getValue(quote.exact) : '';
  const image = sources.find((source) => referenceHasType(source, 'Image'));
  const imageUri = referenceUri(image);
  // Only request a small full-page IIIF derivative, never the full-resolution scan.
  const thumbnail = imageUri && /\/full\/(?:max|full)\/0\/default\.jpg$/u.test(imageUri)
    ? imageUri.replace(/\/full\/(?:max|full)\/0\/default\.jpg$/u, '/full/320,/0/default.jpg') : undefined;
  const href = canvasUri ? toCanvasHref(canvasUri, exact ? { q: exact } : {}) : undefined;
  return {
    uri,
    title: scan ? `p.${scan.page.replace(/^0+(?=\d)/u, '')}` : 'Corpus mention',
    metadata: scan ? `NL-HaNA 1.04.02 · ${scan.inventory} · ${scan.page}` : undefined,
    href: href ?? uri,
    internal: !!href,
    thumbnail,
    quote: quote ? {
      prefix: getValue(quote.prefix), exact, suffix: getValue(quote.suffix),
    } : undefined,
  };
}
