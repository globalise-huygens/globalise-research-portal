import { describe, expect, it } from 'vitest';
import { hitEnd, hitStart, snippetSize, toSnippetHighlight } from './snippets';

describe(toSnippetHighlight.name, () => {
  it('asks the index to mark the text of a document, with its annotations', () => {
    expect(toSnippetHighlight(3)).toEqual({
      fields: { annotatedText: { type: 'annotated', number_of_fragments: 3, fragment_size: snippetSize } },
    });
  });

  it('asks for the translation too, marked with characters of its own', () => {
    const { translation } = toSnippetHighlight(3, 'translation').fields as Record<string, object>;

    expect(translation).toMatchObject({ number_of_fragments: 3, pre_tags: [hitStart], post_tags: [hitEnd] });
  });

  it('marks a translation no further than the index reads a text: a longer one failed the search', () => {
    const { translation } = toSnippetHighlight(3, 'translation').fields as Record<string, { max_analyzed_offset?: number }>;

    // `index.highlight.max_analyzed_offset` is a million, and the limit has to be under it
    expect(translation.max_analyzed_offset).toBeLessThan(1_000_000);
  });
});
