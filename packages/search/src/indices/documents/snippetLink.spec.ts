import { describe, expect, it } from 'vitest';
import { handle } from '@globalise/common/uri';
import type { Snippet } from './snippets';
import { toSnippetHref, toSnippetLabel } from './snippetLink';

const document = 'NL-HaNA_1.04.02_3025_0259-0892';
const original: Snippet = { text: 'ende sijn naer Batavia vertrocken', marks: [], scan: '289' };
const translated: Snippet = { text: 'the ships brought pepper', marks: [], scan: '269', isTranslation: true };
const urlParams = { q: 'translation:(pepper) place:Batavia' };

const paramsOf = (href?: string) => Object.fromEntries(new URL(href!, 'http://localhost').searchParams);
const pathOf = (href?: string) => new URL(href!, 'http://localhost').pathname;

describe(toSnippetHref.name, () => {
  it('opens the document of a snippet with the search and the text of the snippet, for the viewer to find its hit', () => {
    const href = toSnippetHref(document, original, urlParams);

    expect(pathOf(href)).toBe(`/${handle}/inventory:3025/0259-0892`);
    expect(paramsOf(href)).toEqual({ ...urlParams, snippet: original.text });
  });

  it('opens the scan of a snippet of the translation, with the translation next to it', () => {
    const href = toSnippetHref(document, translated, urlParams);

    expect(pathOf(href)).toBe(`/${handle}/inventory:3025/0269`);
    expect(paramsOf(href)).toEqual({ ...urlParams, view: 'translation' });
  });

  it('opens the document with the translation, for a snippet of the translation without a scan', () => {
    const href = toSnippetHref(document, { ...translated, scan: undefined }, urlParams);

    expect(pathOf(href)).toBe(`/${handle}/inventory:3025/0259-0892`);
    expect(paramsOf(href).view).toBe('translation');
  });

  it('has no link for a document without a place in the archive', () => {
    expect(toSnippetHref('3e62b911-f282-4a30-a9dd-cf3ae1b199de', original, urlParams)).toBeUndefined();
  });
});

describe(toSnippetLabel.name, () => {
  it('says on which scan a snippet is', () => {
    expect(toSnippetLabel(original, false)).toBe('Scan 289');
    expect(toSnippetLabel({ ...original, scan: undefined }, false)).toBeUndefined();
  });

  it('says which text a snippet is from, for a document with snippets of its translation', () => {
    expect(toSnippetLabel(translated, true)).toBe('English translation · scan 269');
    expect(toSnippetLabel(original, true)).toBe('Original · scan 289');
  });

  it('names the text of a snippet without a scan', () => {
    expect(toSnippetLabel({ ...translated, scan: undefined }, true)).toBe('English translation');
  });
});
