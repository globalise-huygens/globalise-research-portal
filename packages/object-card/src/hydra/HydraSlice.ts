import { fetchJson, getJsonUrl, getErrorMessage } from '@globalise/common';
import { setCatalogState, useCatalogStore } from '../CatalogStore.ts';
import { isRequested } from '../LoadState.ts';
import { isHydraCollection } from './HydraModel.ts';
import { emptyHydraState, HydraState } from './HydraState.ts';

export type HydraSlice = {
  hydraState: HydraState;
};

export async function loadCatalog(uri: string) {
  const { hydraState } = useCatalogStore.getState();
  if (isRequested(hydraState, uri)) {
    return;
  }
  const loadingState: HydraState = { ...emptyHydraState, uri, isLoading: true };
  setCatalogState({ hydraState: loadingState });

  try {
    const payload = await fetchJson<unknown>(getJsonUrl(uri));
    if (useCatalogStore.getState().hydraState !== loadingState) {
      return;
    }
    if (!isHydraCollection(payload)) {
      throw new Error('Not a collection');
    }
    setCatalogState({
      hydraState: { uri, collection: payload, isLoading: false, isReady: true, error: null },
    });
  } catch (e) {
    if (useCatalogStore.getState().hydraState !== loadingState) {
      return;
    }
    const error = getErrorMessage(e);
    setCatalogState({ hydraState: { ...emptyHydraState, uri, error } });
  }
}

export function useCollection(): HydraState {
  return useCatalogStore((s) => s.hydraState);
}
