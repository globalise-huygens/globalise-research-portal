import { describe, expect, it } from 'vitest';
import { tabs } from '../fields/tabs';
import { toCountText, toShownTabs } from './shownTabs';

describe(toShownTabs.name, () => {
  it('shows every tab until the counts are there', () => {
    expect(toShownTabs(undefined, 'documents')).toEqual(tabs);
  });

  it('shows the tabs that were counted: those whose index has records', () => {
    const counts = [{ tab: 'documents' as const, count: 3 }, { tab: 'ships' as const, count: null }];
    expect(toShownTabs(counts, 'documents')).toEqual(['documents', 'ships']);
  });

  it('always shows the open tab, and keeps the order of the tabs', () => {
    const counts = [{ tab: 'documents' as const, count: 3 }, { tab: 'ships' as const, count: 0 }];
    expect(toShownTabs(counts, 'places')).toEqual(['documents', 'places', 'ships']);
  });
});

describe(toCountText.name, () => {
  it('writes the number with thousands separators', () => {
    expect(toCountText({ tab: 'documents', count: 188154 })).toBe('188,154');
    expect(toCountText({ tab: 'documents', count: 0 })).toBe('0');
  });

  it('writes a dash for a tab that can’t search the query, and a question mark for a count that failed', () => {
    expect(toCountText({ tab: 'ships', count: null })).toBe('–');
    expect(toCountText({ tab: 'ships', count: null, failed: true })).toBe('?');
  });
});
