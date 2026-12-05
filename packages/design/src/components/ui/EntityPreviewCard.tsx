import { IconArrowTopRight } from '../icons';
import { cn } from '../../lib';
import * as React from 'react';
import { Popover } from './Popover';
import { Tooltip } from './Tooltip';
import { EntityBadge, type EntityBadgeType } from './EntityBadge';
import { getEntityTypeLabel, type EntityType } from './EntityIcon';
import { getPresentationFamily } from '@globalise/common';
import { ObjectCardExternalLink } from './ObjectCard';

export type EntityPreviewCardAutomationBadge = 'ner' | 'lin';

export type EntityPreviewCardType = EntityType;

export type EntityPreviewCardData = {
  type: EntityPreviewCardType;
  title: React.ReactNode;
  properties?: EntityPreviewCardProperty[];
  badges?: EntityPreviewCardAutomationBadge[];
  icon?: React.ReactNode;
  openFullCardLabel?: string;
  openFullCardHref?: string;
  openFullCardExternal?: boolean;
};

export type EntityPreviewCardProps = {
  data: EntityPreviewCardData;
  className?: string;
};

export type EntityPreviewCardProperty = {
  label: string;
  value: React.ReactNode;
};

function getEntityBadgeType(
  type: EntityPreviewCardType,
): EntityBadgeType | 'entity' {
  if (type === 'classification') {
    return 'concept';
  }

  if (type === 'polity') {
    return 'organisation';
  }

  if (type === 'quantity') {
    return 'dimensions';
  }

  if (type === 'event') {
    return 'occurrence';
  }

  return type;
}

function getAutomationBadges(
  badges: EntityPreviewCardAutomationBadge[] | undefined,
) {
  if (!badges?.includes('ner')) {
    return [];
  }

  return badges.includes('lin')
    ? (['ner', 'lin'] as const)
    : (['ner'] as const);
}

function EntityPreviewCard({ data, className }: EntityPreviewCardProps) {
  const automationBadges = getAutomationBadges(data.badges);
  const openFullCardLabel = data.openFullCardLabel ?? 'Open full object card';
  const categoryLabel = getEntityTypeLabel(data.type);
  let title = data.title;
  if (data.openFullCardHref) {
    if (data.openFullCardExternal) {
      title = (
        <ObjectCardExternalLink href={data.openFullCardHref}>
          {data.title}
        </ObjectCardExternalLink>
      );
    } else {
      title = <a href={data.openFullCardHref}>{data.title}</a>;
    }
  }

  return (
    <Popover
      size="compact"
      className={cn('preview-card-surface', 'entity-preview-card', className)}
    >
      <div className="header">
        <div className="identity">
          <div className="leading-row">
            <Tooltip
              label={`Category: ${categoryLabel}`}
              placement="top"
            >
              <span
                role="img"
                aria-label={`Category: ${categoryLabel}`}
                className="category-trigger"
                data-type={getEntityBadgeType(data.type)}
                data-presentation-family={getPresentationFamily(data.type)}
              >
                {data.icon ? (
                  <span className="category-icon">
                    {data.icon}
                  </span>
                ) : (
                  <span className="category-initial">
                    {categoryLabel.slice(0, 1)}
                  </span>
                )}
              </span>
            </Tooltip>
            {automationBadges.map((badge) => (
              <EntityBadge
                key={badge}
                type={badge}
                className="automation-badge"
              >
                {badge.toUpperCase()}
              </EntityBadge>
            ))}
          </div>
          <div className="title preview-card-title">
            {title}
          </div>
        </div>

        <div className="actions">
          {data.openFullCardHref && (
            <a
              href={data.openFullCardHref}
              aria-label={openFullCardLabel}
              className="icon-action"
              target={data.openFullCardExternal ? '_blank' : undefined}
              rel={data.openFullCardExternal ? 'noopener noreferrer' : undefined}
            >
              <IconArrowTopRight aria-hidden="true" className="icon-action-icon" />
            </a>
          )}
        </div>
      </div>

      {(data.properties?.length ?? 0) > 0 && (
        <dl className="properties">
          {data.properties?.map((property) => (
            <div
              key={property.label}
              className="property"
            >
              <dt className="property-label">
                {property.label}
              </dt>
              <dd className={cn('property-value', typeof property.value === 'string' && 'is-text')}>
                {property.value}
              </dd>
            </div>
          ))}
        </dl>
      )}

    </Popover>
  );
}

export { EntityPreviewCard };
