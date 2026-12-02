import {
  findByPath,
  getLinkedArtEntityType,
  type LinkedArtNode,
} from '@globalise/common';

export type ResolvedVoyageRoute = {
  ship: string;
  voyage: string;
};

export function resolveVoyageRoute(
  uri: string,
  voyage: LinkedArtNode | null,
): ResolvedVoyageRoute {
  if (!voyage) {
    throw new Error('The voyage record could not be loaded.');
  }
  const ships = findByPath(voyage, ['moved'])
    .map((node) => node.id)
    .filter((id) => !!id && getLinkedArtEntityType(id) === 'ship');
  const [ship, ...others] = [...new Set(ships)];
  if (!ship || others.length) {
    throw new Error('This voyage must reference exactly one ship.');
  }
  return { ship, voyage: voyage.id ?? uri };
}
