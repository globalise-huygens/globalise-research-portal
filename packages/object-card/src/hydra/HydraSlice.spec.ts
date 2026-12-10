import * as common from '@globalise/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCatalogStore } from '../CatalogStore';
import { loadCatalog } from './HydraSlice';
import { emptyHydraState } from './HydraState';

describe('catalogue loading', () => {
  function deferred() {
    let resolve!: (value: unknown) => void;
    const promise = new Promise<unknown>((yes) => {
      resolve = yes;
    });
    return { promise, resolve };
  }
  const page = (name: string) => `https://example.com/catalog/${name}.json`;
  const collection = (name: string) => ({ '@id': page(name), '@type': 'Collection', member: [] });

  beforeEach(() => {
    vi.spyOn(common, 'fetchJson').mockReset();
    useCatalogStore.setState({ hydraState: { ...emptyHydraState } });
  });

  it('hides the previous collection while another page loads', async () => {
    vi.mocked(common.fetchJson).mockResolvedValueOnce(collection('page-1'));
    await loadCatalog(page('page-1'));
    const pending = deferred();
    vi.mocked(common.fetchJson).mockReturnValueOnce(pending.promise);
    const loading = loadCatalog(page('page-2'));
    expect(useCatalogStore.getState().hydraState).toMatchObject({
      uri: page('page-2'), isLoading: true, isReady: false, collection: null,
    });
    pending.resolve(collection('page-2'));
    await loading;
  });

  it('ignores a late response from an earlier request', async () => {
    const first = deferred();
    vi.mocked(common.fetchJson)
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(collection('page-2'));
    const old = loadCatalog(page('page-1'));
    await loadCatalog(page('page-2'));
    first.resolve(collection('page-1'));
    await old;
    expect(useCatalogStore.getState().hydraState.collection?.['@id']).toBe(page('page-2'));
  });

  afterEach(() => vi.restoreAllMocks());
});
