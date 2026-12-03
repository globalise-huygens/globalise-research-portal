import { useCard } from './CardSlice.ts';
import { ConceptCard } from './skos';
import { EntityCard } from './linkedart';

export function ObjectCardView({ focused }: { focused?: string }) {
  const { type, isReady, error } = useCard();

  if (error) {
    return <div>Error: {error}</div>;
  }
  if (!isReady) {
    return <div>Loading...</div>;
  }
  if (type === 'skos') {
    return <ConceptCard/>;
  }
  if (type === 'entity') {
    return <EntityCard focused={focused}/>;
  }
  return null;
}