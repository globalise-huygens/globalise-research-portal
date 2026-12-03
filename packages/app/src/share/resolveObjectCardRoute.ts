import {
  findByPath,
  getLinkedArtEntityType,
  type LinkedArtEntityType,
  type LinkedArtNode,
} from '@globalise/common';

export type ObjectCardRouteRule = {
  property: string;
  target: LinkedArtEntityType;
};

export type ResolvedObjectCardRoute = {
  uri: string;
  focused: string;
};

const routeRules: Partial<Record<LinkedArtEntityType, ObjectCardRouteRule>> = {
  voyage: { property: 'moved', target: 'ship' },
  rulership: { property: 'had_subject_population', target: 'polity' },
};

export function getObjectCardRouteRule(uri: string): ObjectCardRouteRule | undefined {
  return routeRules[getLinkedArtEntityType(uri)];
}

export function resolveObjectCardRoute(
  uri: string,
  record: LinkedArtNode | null,
  { property, target }: ObjectCardRouteRule,
): ResolvedObjectCardRoute {
  if (!record) {
    throw new Error('The record could not be loaded.');
  }
  const targets = findByPath(record, [property])
    .map((node) => node.id)
    .filter((id) => !!id && getLinkedArtEntityType(id) === target);
  const [found, ...others] = [...new Set(targets)];
  if (!found || others.length) {
    throw new Error(`This record must reference exactly one ${target}.`);
  }
  return { uri: found, focused: record.id ?? uri };
}
