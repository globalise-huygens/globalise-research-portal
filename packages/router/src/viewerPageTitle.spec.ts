import { describe, expect, it } from 'vitest';
import { getViewerPageTitle } from './viewerPageTitle';

describe('viewer page title', () => {
  it('names the inventory', () => {
    expect(getViewerPageTitle({ inventory: '1' }))
      .toBe('Inventory 1 - Archive viewer - Globalise');
  });

  it('names the page', () => {
    expect(getViewerPageTitle({ inventory: '1', page: '2' }))
      .toBe('Inventory 1 - page 2 - Archive viewer - Globalise');
  });

  it('names the pages of a document', () => {
    expect(getViewerPageTitle({ inventory: '1', page: '2', endPage: '3' }))
      .toBe('Inventory 1 - page 2-3 - Archive viewer - Globalise');
  });

  it('puts the document between inventory and page when known', () => {
    expect(getViewerPageTitle({ inventory: '1', page: '2' }, 'foo'))
      .toBe('Inventory 1 - foo - page 2 - Archive viewer - Globalise');
  });
});
