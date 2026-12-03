import { parseCanvasId } from '@globalise/common/uri';
import type { TextRangeMapping } from './calculateHtrOffsets';
import { isHit, parseAnnotatedText } from './parseAnnotatedText';

/**
 * The scan that each snippet of a document is on: the scan of its first hit. `snippets` are in the
 * order of the text, as the index gives them, so each is looked for after the one before; a text
 * that is in the document twice is then found in its own place. `mappings` say which part of the
 * text is on which scan (the offset database, as the viewer uses it). A snippet that is not found
 * in the text, or in a part that no scan has, has no scan.
 */
export function locateSnippets(snippets: readonly string[], plainText: string, mappings: readonly TextRangeMapping[]): (string | undefined)[] {
  let searchFrom = 0;
  return snippets.map((snippet) => {
    const { plainText: text, segments } = parseAnnotatedText(snippet);
    const start = plainText.indexOf(text, searchFrom);
    if (start === -1) {
      return undefined;
    }
    searchFrom = start + text.length;
    const hit = start + (segments.find(isHit)?.start ?? 0);
    const mapping = mappings.find(({ normalizedFrom, normalizedTo }) => normalizedFrom <= hit && hit < normalizedTo);
    return mapping && toScanNumber(mapping.canvasId);
  });
}

// The number of a scan in its inventory number, as an archive counts them: "647" of scan 0647
function toScanNumber(canvasId: string): string | undefined {
  return parseCanvasId(canvasId)?.page.replace(/^0+(?=.)/, '');
}
