import { PageLoading } from '@globalise/design';
import { useCard } from './CardSlice.ts';
import { ConceptCard } from './skos';
import { EntityCard } from './linkedart';

export const loadingRecordLabel = 'Loading record…';

export function ObjectCardView({ uri, focused }: {
  uri: string;
  focused?: string;
}) {
  const { uri: loadedUri, type, isReady, error } = useCard();

  // Route changes render before the loading effect runs.
  if (loadedUri !== uri) {
    return <PageLoading label={loadingRecordLabel}/>;
  }
  if (error) {
    return <div>Error: {error}</div>;
  }
  if (!isReady) {
    return <PageLoading label={loadingRecordLabel}/>;
  }
  if (type === 'skos') {
    return <ConceptCard/>;
  }
  if (type === 'entity') {
    return <EntityCard focused={focused}/>;
  }
  return null;
}
