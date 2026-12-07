import { describe, expect, it } from 'vitest';
import { tabs } from '../fields/tabs';
import { toCountText, toRoundedCountText, toShownTabs, toTabColumns } from './shownTabs';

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

describe(toRoundedCountText.name, () => {
  const rounded = (count: number | null, failed?: true) => toRoundedCountText({ tab: 'documents', count, ...(failed && { failed }) });

  it('writes a number below a thousand as it is', () => {
    expect(rounded(0)).toBe('0');
    expect(rounded(47)).toBe('47');
    expect(rounded(999)).toBe('999');
  });

  it('rounds thousands, and says so', () => {
    expect(rounded(2961)).toBe('~\u00a03k');
    expect(rounded(44736)).toBe('~\u00a045k');
    expect(rounded(728921)).toBe('~\u00a0729k');
  });

  it('rounds millions to one decimal', () => {
    expect(rounded(1234567)).toBe('~\u00a01.2M');
    expect(rounded(999600)).toBe('~\u00a01M');
  });

  it('leaves the sign out for a number that is exactly that', () => {
    expect(rounded(3000)).toBe('3k');
    expect(rounded(2_000_000)).toBe('2M');
  });

  it('writes a dash and a question mark as the exact count does', () => {
    expect(rounded(null)).toBe('–');
    expect(rounded(null, true)).toBe('?');
  });
});

describe(toTabColumns.name, () => {
  // The rows as the page makes them: a tab goes on the next row when it does not fit on this one
  const toRows = (tabCount: number, open: number): number[] => {
    const columns = toTabColumns(tabCount);
    const rows = [{ width: 0, tabs: 0 }];
    for (let tab = 0; tab < tabCount; tab++) {
      const width = tab === open ? 2 : 1;
      if (rows.at(-1)!.width + width > columns) {
        rows.push({ width: 0, tabs: 0 });
      }
      rows.at(-1)!.width += width;
      rows.at(-1)!.tabs += 1;
    }
    return rows.map(({ tabs }) => tabs);
  };

  it('puts the tabs on two rows wherever the open tab is, and leaves no tab alone on its row', () => {
    for (const tabCount of [6, 7, 8, 9, 10]) {
      for (let open = 0; open < tabCount; open++) {
        const rows = toRows(tabCount, open);
        expect(rows, `${tabCount} tabs, open ${open}`).toHaveLength(2);
        expect(Math.min(...rows), `${tabCount} tabs, open ${open}`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('has the eight tabs of the search in rows of four and five columns', () => {
    expect(toTabColumns(8)).toBe(5);
    expect(toRows(8, 0)).toEqual([4, 4]);
    expect(toRows(8, 7)).toEqual([5, 3]);
  });
});
