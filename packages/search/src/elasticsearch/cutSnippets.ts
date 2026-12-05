import type { Offsets } from '@knaw-huc/faceted-search-react';
import type { Snippet } from '../indices/documents/snippets';

/** A snippet that is cut from a text, with the place in that text of its first hit */
export type CutSnippet = {
  snippet: Snippet;
  firstHit: Offsets;
};

const isSpace = (character: string | undefined) => character === undefined || /\s/.test(character);

/**
 * The snippets of a text: the passages around its hits, each about `size` characters, with its
 * hits in the middle and as much of the text before them as after them.
 *
 * - Hits that are close together are one snippet, in the middle of it as a group: every next hit
 *   that ends within half a snippet of the first. A hit further on starts a snippet of its own.
 * - No text is in two snippets: a snippet reaches no further than halfway to the hits of the
 *   snippet before it and of the one after it. What it can't have on one side, at the start or
 *   the end of the text too, it has more of on the other.
 * - A snippet starts and ends at a word, and is a part of the text as it is: the viewer finds the
 *   hit of a snippet by its text.
 *
 * `hits` are the places of the hits in `text`, in its order, each after the one before it.
 * `leftOut` are parts of `text` that are no text to show, as the copy that the index has of the
 * end of a document: a snippet does not run on into one.
 */
export function cutSnippets(text: string, hits: readonly Offsets[], size: number, leftOut: readonly Offsets[] = []): CutSnippet[] {
  const groups = groupHits(hits, size / 2);
  // Where a part that is left out starts or ends, the text next to it starts or ends too
  const edges = new Set(leftOut.flatMap((part) => [part.start, part.end]));
  return groups.map((group, at) => {
    const [firstHit] = group;
    const span = toSpan(group);
    const from = Math.max(
      at > 0 ? Math.ceil((toSpan(groups[at - 1]).end + span.start) / 2) : 0,
      ...leftOut.filter((part) => part.end <= span.start).map((part) => part.end),
    );
    const to = Math.min(
      at < groups.length - 1 ? Math.floor((span.end + groups[at + 1][0].start) / 2) : text.length,
      ...leftOut.filter((part) => part.start >= span.end).map((part) => part.start),
    );
    const { start, end } = toWholeWords(text, toWindow(span, size, from, to), span, edges);
    return {
      firstHit,
      snippet: {
        text: text.slice(start, end),
        hits: group.map((hit) => ({ start: hit.start - start, end: hit.end - start })),
      },
    };
  });
}

// The hits that are shown together: each next hit that ends within `maxSpan` of the first of them
function groupHits(hits: readonly Offsets[], maxSpan: number): Offsets[][] {
  const groups: Offsets[][] = [];
  for (const hit of hits) {
    const group = groups.at(-1);
    if (group && hit.end - group[0].start <= maxSpan) {
      group.push(hit);
    } else {
      groups.push([hit]);
    }
  }
  return groups;
}

// From the start of the first hit of a group to the end of its last
function toSpan(group: readonly Offsets[]): Offsets {
  return { start: group[0].start, end: group[group.length - 1].end };
}

// `size` characters with `span` in the middle, between `from` and `to`: what does not fit on one
// side is added on the other
function toWindow(span: Offsets, size: number, from: number, to: number): Offsets {
  const room = Math.max(0, size - (span.end - span.start));
  const roomBefore = span.start - from;
  const roomAfter = to - span.end;
  const before = Math.min(roomBefore, Math.max(Math.ceil(room / 2), room - roomAfter));
  const after = Math.min(roomAfter, room - before);
  return { start: span.start - before, end: span.end + after };
}

// The window without the part of a word that it starts or ends in, and without space around it.
// The hits stay whole. `edges` are places where a word starts or ends without a space
function toWholeWords(text: string, window: Offsets, span: Offsets, edges: ReadonlySet<number>): Offsets {
  let { start, end } = window;
  if (!isSpace(text[start - 1]) && !edges.has(start)) {
    while (start < span.start && !isSpace(text[start])) {
      start++;
    }
  }
  while (start < span.start && isSpace(text[start])) {
    start++;
  }
  if (!isSpace(text[end]) && !edges.has(end)) {
    while (end > span.end && !isSpace(text[end - 1])) {
      end--;
    }
  }
  while (end > span.end && isSpace(text[end - 1])) {
    end--;
  }
  return { start, end };
}
