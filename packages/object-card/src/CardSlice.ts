import { fetchJson, getJsonUrl, isLinkedArtNode, getErrorMessage } from '@globalise/common';
import { setObjectCardState, useObjectCardStore } from './ObjectCardStore.ts';
import { isSkosConcept, setConcept } from './skos';
import { setEntity } from './linkedart';
import { CardType, CardState, emptyCardState } from './CardState.ts';
import { isRequested } from './LoadState.ts';

export type CardSlice = {
  cardState: CardState;
};

export async function loadObjectCard(uri: string) {
  const { cardState } = useObjectCardStore.getState();
  if (isRequested(cardState, uri)) {
    return;
  }
  const loadingState: CardState = { ...emptyCardState, uri, isLoading: true };
  setObjectCardState({ cardState: loadingState });

  try {
    const payload = await fetchJson<unknown>(getJsonUrl(uri));
    if (useObjectCardStore.getState().cardState !== loadingState) {
      return;
    }
    const type = getType(uri, payload);
    setObjectCardState({
      cardState: { uri, type, isLoading: false, isReady: true, error: null },
    });
  } catch (e) {
    if (useObjectCardStore.getState().cardState !== loadingState) {
      return;
    }
    const error = getErrorMessage(e);
    setObjectCardState({ cardState: { ...emptyCardState, uri, error } });
  }
}

export function useCard(): CardState {
  return useObjectCardStore((s) => s.cardState);
}

function getType(uri: string, payload: unknown): CardType {
  if (isSkosConcept(payload)) {
    setConcept(uri, payload);
    return 'skos';
  }
  if (isLinkedArtNode(payload)) {
    setEntity(uri, payload);
    return 'entity';
  }
  throw new Error('Not a concept or entity');
}
