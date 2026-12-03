import { findAnnotationType } from '../fields/annotationTypes';
import type { Snippet } from '../indices/documents/snippets';
import { isHit, parseAnnotatedText } from './parseAnnotatedText';

const typePrefix = 'type:';

/**
 * A snippet as the index gives it, with its annotations and hits written in the text, as a text
 * and its marks. The browser gets this: the hit terms of the index can be thousands of characters.
 */
export function toSnippet(annotatedText: string): Snippet {
  const { plainText, segments } = parseAnnotatedText(annotatedText);
  return {
    text: plainText,
    marks: segments
      .map((segment) => ({
        start: segment.start,
        end: segment.end,
        isHit: isHit(segment),
        types: segment.annotations.flatMap((annotation) => toAnnotationType(annotation) ?? []),
      }))
      .filter((mark) => mark.isHit || mark.types.length > 0),
  };
}

// `type:Place`; and `Place`, as the documents of an earlier run of the index have it. The ids of
// an annotation (`placeId:GLOB2_894`) and its hit term are no types
function toAnnotationType(annotation: string): string | undefined {
  return findAnnotationType(annotation.startsWith(typePrefix) ? annotation.slice(typePrefix.length) : annotation);
}
