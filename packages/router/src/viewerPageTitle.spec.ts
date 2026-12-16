import { describe, expect, it } from 'vitest';
import { getViewerPageTitle } from './viewerPageTitle';

describe('viewer page title', () => {
  it('names the inventory', () => {
    expect(getViewerPageTitle({ inventory: '1' }))
      .toBe('Inventory 1 · Globalise');
  });

  it('puts the scan before the inventory', () => {
    expect(getViewerPageTitle({ inventory: '1', page: '2' }))
      .toBe('Scan 2 · Inventory 1 · Globalise');
  });

  it('names the scans of a document', () => {
    expect(getViewerPageTitle({ inventory: '1', page: '2', endPage: '3' }))
      .toBe('Scan 2-3 · Inventory 1 · Globalise');
  });

  it('puts the document before the scan and inventory when known', () => {
    expect(getViewerPageTitle({ inventory: '1', page: '2' }, 'foo'))
      .toBe('foo · Scan 2 · Inventory 1 · Globalise');
  });
});
