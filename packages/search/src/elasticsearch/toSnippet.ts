import type { Offsets } from '@knaw-huc/faceted-search-react';
import { hitEnd, hitStart, type Snippet } from '../indices/documents/snippets';
import { isHit, parseAnnotatedText } from './parseAnnotatedText';

/**
 * A snippet as the index gives it, with its annotations and hits written in the text, as a text
 * and the places of its hits. The browser gets this: the index writes what it searched for in
 * every hit, which can be thousands of characters.
 */
export function toSnippet(annotatedText: string): Snippet {
  const { plainText, segments } = parseAnnotatedText(annotatedText);
  return { text: plainText, hits: segments.filter(isHit).map(({ start, end }) => ({ start, end })) };
}

/**
 * A snippet of the translation as the index gives it, with `hitStart` and `hitEnd` around its
 * hits, as a text and the places of its hits. The translation has no annotations.
 */
export function toTranslationSnippet(markedText: string): Snippet {
  const hits: Offsets[] = [];
  let text = '';
  markedText.split(hitStart).forEach((part, at) => {
    const [hit, rest] = part.split(hitEnd);
    // The first part is before any hit; the others start with one
    if (at > 0 && rest !== undefined) {
      hits.push({ start: text.length, end: text.length + hit.length });
    }
    text += part.replace(hitEnd, '');
  });
  return { text, hits, isTranslation: true };
}
