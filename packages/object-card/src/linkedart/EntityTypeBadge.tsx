import {
  EntityBadge,
  EntityBadgeType,
  IconEntityPerson,
  IconEntityShip,
  IconEntityPolity,
  IconEntityOrganisation,
  IconEntityPlace,
  IconEvents,
  IconToll,
} from '@globalise/design';
import { LinkedArtEntityType } from '@globalise/common';

const badgeByEntityType: Record<LinkedArtEntityType, EntityBadgeType | null> = {
  person: 'person',
  place: 'place',
  organization: 'organisation',
  polity: 'polity',
  rulership: 'rulership',
  ship: 'ship',
  voyage: 'voyage',
  conversion: 'conversion',
  occurrence: 'occurrence',
  concept: 'concept',
  conceptscheme: 'concept',
  collection: 'concept',
  unknown: null,
};

type EntityTypeBadgeProps = {
  type: LinkedArtEntityType;
};

export function EntityTypeBadge({ type }: EntityTypeBadgeProps) {
  const badgeType = badgeByEntityType[type];
  if (!badgeType) {
    return null;
  }
  return (
    <EntityBadge type={badgeType} icon={getEntityTypeIcon(type)}>
      {type === 'organization' ? 'organisation' : type}
    </EntityBadge>
  );
}

export function getEntityTypeIcon(type: LinkedArtEntityType) {
  switch (type) {
    case 'organization':
      return <IconEntityOrganisation aria-hidden="true" />;
    case 'polity':
      return <IconEntityPolity aria-hidden="true" />;
    case 'ship':
      return <IconEntityShip aria-hidden="true" />;
    case 'person':
      return <IconEntityPerson aria-hidden="true" />;
    case 'place':
      return <IconEntityPlace aria-hidden="true" />;
    case 'occurrence':
      return <IconEvents aria-hidden="true" />;
    case 'conversion':
      return <IconToll aria-hidden="true" />;
    default:
      return undefined;
  }
}
