import { describe, expect, it } from 'vitest';
import { getLastPage, hasMoreThanShown, isWithinReach, toRangeText } from './pages';

describe(getLastPage.name, () => {
  it.each([
    [0, 10, 1],
    [1, 10, 1],
    [10, 10, 1],
    [11, 10, 2],
    [92, 25, 4],
    [300, 50, 6],
  ])('is the page with the last of %i results, %i on a page: %i', (total, pageSize, lastPage) => {
    expect(getLastPage(total, pageSize)).toBe(lastPage);
  });

  it('is no further than Elasticsearch pages into the results', () => {
    expect(getLastPage(188_154, 10)).toBe(1000);
    expect(getLastPage(188_154, 25)).toBe(400);
    expect(getLastPage(188_154, 50)).toBe(200);
  });
});

describe(isWithinReach.name, () => {
  it('says whether Elasticsearch gives a page', () => {
    expect(isWithinReach(1000, 10)).toBe(true);
    expect(isWithinReach(1001, 10)).toBe(false);
    expect(isWithinReach(200, 50)).toBe(true);
    expect(isWithinReach(201, 50)).toBe(false);
  });
});

describe(hasMoreThanShown.name, () => {
  it('says whether a search has more results than can be paged through', () => {
    expect(hasMoreThanShown(10_000)).toBe(false);
    expect(hasMoreThanShown(10_001)).toBe(true);
  });
});

describe(toRangeText.name, () => {
  it('says which results a page shows', () => {
    expect(toRangeText(0, 10, 188_154)).toBe('1–10 of 188,154');
    expect(toRangeText(10, 10, 188_154)).toBe('11–20 of 188,154');
    expect(toRangeText(75, 17, 92)).toBe('76–92 of 92');
    expect(toRangeText(1_000, 10, 5_000)).toBe('1,001–1,010 of 5,000');
  });

  it('says it for one result', () => {
    expect(toRangeText(0, 1, 1)).toBe('1 of 1');
    expect(toRangeText(20, 1, 21)).toBe('21 of 21');
  });
});
