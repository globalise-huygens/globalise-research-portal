import { describe, expect, it } from 'vitest';
import { toPage, toScanNumber } from './scanNumber';

describe(toScanNumber.name, () => {
  it('leaves out the zeros in front of the number', () => {
    expect(toScanNumber('0647')).toBe('647');
    expect(toScanNumber('1205')).toBe('1205');
  });

  it('keeps the zero of the first scan of some inventory numbers', () => {
    expect(toScanNumber('0000')).toBe('0');
  });
});

describe(toPage.name, () => {
  it('gives the page of a scan as the address of the viewer has it', () => {
    expect(toPage('647')).toBe('0647');
    expect(toPage(toScanNumber('0010'))).toBe('0010');
  });
});
