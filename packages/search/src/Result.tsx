import { JSX, ReactNode } from 'react';
import { Link } from 'react-aria-components';
import type { LinkedArtEntityType } from '@globalise/common';
import { cn, EntityBadge, EntityIcon, type EntityTagType } from '@globalise/design';
import { EntityTypeBadge } from '@globalise/object-card';
import type { Period } from './indices/dateText';
import { useShowOpened } from './openedResult/useOpenedResult';
import classes from './Result.module.css';

export type ResultProps = {
  type: EntityTagType;
  // When it is from: one date, or the first and the last. A result without dates has none
  period: Period;
  // What the dates are, said above them: "active" for a person
  periodLabel?: string;
  // The dates come after the list: the row is as high without them as with them
  keepsRoomForPeriod?: boolean;
  title: string;
  // Where the title leads: the object card of a record, the viewer for a document
  href?: string;
  // Called when the title is followed
  onOpen?: () => void;
  // The page comes back to this result: it is brought into view, with the focus on its title
  isOpened?: boolean;
  // The parts of the line under the title: texts, or a text with a card of its own
  subline?: ReactNode[];
  children?: ReactNode;
};

// The types of results that the catalog lists, by their name there
const catalogTypes: Partial<Record<EntityTagType, LinkedArtEntityType>> = {
  person: 'person', place: 'place', ship: 'ship', organisation: 'organization', polity: 'polity', conversion: 'conversion',
};

/**
 * The badge of the type of a result, as the lists of the catalog have it for their records
 * (`EntityTypeBadge`). The catalog has no badge for a document or a concept: theirs is the same
 * badge of the design package, with their own icon.
 */
function TypeBadge({ type }: { type: EntityTagType }) {
  const catalogType = catalogTypes[type];
  if (catalogType) {
    return <EntityTypeBadge type={catalogType}/>;
  }
  const icon = type === 'document' || type === 'concept' ? <EntityIcon type={type}/> : undefined;
  return <EntityBadge type={type} icon={icon}>{type}</EntityBadge>;
}

/**
 * A row of a result list, as the design has it (glob-portal-infomodel#158): the badge of its type
 * with its dates under it, then the title and one more line. Every tab has the same.
 */
export default function Result({
  type, period, periodLabel, keepsRoomForPeriod = false, title, href, onOpen, isOpened = false, subline = [], children,
}: ResultProps): JSX.Element {
  const [begin, end] = period;
  const titleRef = useShowOpened<HTMLAnchorElement>(isOpened);
  return (
    <li className={classes.resultCard} data-test="result">
      <div className={cn(classes.aside, keepsRoomForPeriod && classes.roomForPeriod)}>
        <span className={classes.badge} data-test="result-type"><TypeBadge type={type}/></span>

        {begin && periodLabel && <span className={classes.periodLabel} data-test="result-date-label">{periodLabel}</span>}

        {/* Under each other on a wide screen, next to each other on a narrow one */}
        <div className={classes.period} data-test="result-date">
          {begin && <span>{begin}</span>}
          {end && <span>–</span>}
          {end && <span>{end}</span>}
        </div>
      </div>

      <div className={classes.main}>
        <h2 data-test="result-title">
          {href
            ? <Link ref={titleRef} href={href} onPress={onOpen} aria-current={isOpened || undefined} className={classes.titleLink}>{title}</Link>
            : title}
        </h2>

        {subline.length > 0 && (
          <ul className={classes.metadata} data-test="result-subline">
            {subline.map((item, idx) => <li key={idx}>{item}</li>)}
          </ul>
        )}

        {children}
      </div>
    </li>
  );
}
