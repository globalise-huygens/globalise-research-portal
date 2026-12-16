import './EntityCard.css';
import {
  findByPath,
  getEntityIdentifiers,
  getJsonUrl,
  getLinkedArtEntityType,
} from '@globalise/common';
import {
  ObjectCard,
  ObjectCardBody,
  ObjectCardHeader,
  ObjectCardPanel,
  ObjectCardStat,
  ObjectCardStats,
  ObjectCardTitle,
} from '@globalise/design';
import { CardCopyAction } from '../CardCopyAction.tsx';
import { CardOpenAction } from '../CardOpenAction.tsx';
import {
  ConversionCardBody,
  ConversionOverview,
} from './conversion/ConversionCardBody.tsx';
import { getEntityCardTitle } from './EntityCardTitle.ts';
import { useEntity } from './EntitySlice.ts';
import { EntitySummary } from './EntitySummary.tsx';
import { EntityTypeBadge } from './EntityTypeBadge.tsx';
import { EventSection } from './EventSection.tsx';
import { eventKeys, relationKeys, statusKeys } from './LabeledKey.ts';
import { NodeList } from './NodeList.tsx';
import {
  OccurrenceCardBody,
  OccurrenceOverview,
} from './occurrence/OccurrenceCardBody.tsx';
import {
  PersonCardBody,
  PersonOverview,
} from './PersonCardBody.tsx';
import { PlaceCardBody } from './place/PlaceCardBody.tsx';
import { PolityCardBody } from './polity/PolityCardBody.tsx';
import { OrganisationCardBody } from './organisation/OrganisationCardBody.tsx';
import { OrganisationOverview } from './organisation/OrganisationOverview.tsx';
import { PlaceOverview } from './place/PlaceOverview.tsx';
import { ShipCardBody } from './ship/ShipCardBody.tsx';
import { ShipOverview } from './ship/ShipOverview.tsx';
import { SourceList } from './SourceList.tsx';
import { StatusSection } from './StatusSection.tsx';

export function EntityCard({ focused }: { focused?: string }) {
  const { uri, entity } = useEntity();

  if (!uri || !entity) {
    return null;
  }

  const identifiers = getEntityIdentifiers(entity);
  const sources = findByPath(entity, ['referred_to_by']);
  const entityType = getLinkedArtEntityType(uri);
  let body;
  if (entityType === 'person') {
    body = <PersonCardBody entity={entity} />;
  } else if (entityType === 'ship') {
    body = <ShipCardBody entity={entity} focused={focused} />;
  } else if (entityType === 'place') {
    body = <PlaceCardBody entity={entity} />;
  } else if (entityType === 'occurrence') {
    body = <OccurrenceCardBody entity={entity} />;
  } else if (entityType === 'conversion') {
    body = <ConversionCardBody entity={entity} />;
  } else if (entityType === 'organization') {
    body = <OrganisationCardBody entity={entity} />;
  } else if (entityType === 'polity') {
    body = <PolityCardBody entity={entity} focused={focused} />;
  }
  const title = getEntityCardTitle(uri, entity);
  const cardType = entityType === 'organization' ? 'organisation' : entityType;
  const cardClass = body ? `entity-card ${cardType}-card` : 'entity-card';
  const showIdentifiers = !body && identifiers.length > 0;

  return (
    <ObjectCard className={cardClass}>
      <ObjectCardHeader
        actions={
          <>
            <CardCopyAction uri={uri} label="Copy entity URI" />
            <CardOpenAction url={getJsonUrl(uri)} label="Open entity JSON-LD" />
          </>
        }
      >
        <EntityTypeBadge type={entityType} />
        <ObjectCardTitle>{title}</ObjectCardTitle>
        {entityType === 'person' && <PersonOverview entity={entity} />}
        {entityType === 'ship' && <ShipOverview entity={entity} />}
        {entityType === 'organization' && <OrganisationOverview entity={entity} />}
        {entityType === 'place' && <PlaceOverview entity={entity} />}
        {entityType === 'occurrence' && <OccurrenceOverview entity={entity} />}
        {entityType === 'conversion' && <ConversionOverview entity={entity} />}
        {showIdentifiers && (
          <ObjectCardStats>
            <ObjectCardStat>{identifiers.join(', ')}</ObjectCardStat>
          </ObjectCardStats>
        )}
      </ObjectCardHeader>
      {body ?? (
        <ObjectCardBody>
          <ObjectCardPanel side="left">
            <EntitySummary entity={entity} />
            {eventKeys.map((labeledKey) => (
              <EventSection
                key={labeledKey.key}
                entity={entity}
                labeledKey={labeledKey}
              />
            ))}
            {!!sources.length && <SourceList sources={sources} />}
          </ObjectCardPanel>
          <ObjectCardPanel side="right">
            {statusKeys.map((labeledKey) => (
              <StatusSection
                key={labeledKey.key}
                entity={entity}
                labeledKey={labeledKey}
              />
            ))}
            {relationKeys.map((labeledKey) => (
              <NodeList
                key={labeledKey.key}
                title={labeledKey.label}
                nodes={findByPath(entity, [labeledKey.key])}
              />
            ))}
          </ObjectCardPanel>
        </ObjectCardBody>
      )}
    </ObjectCard>
  );
}
