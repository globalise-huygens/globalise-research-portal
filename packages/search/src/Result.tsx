import { JSX, ReactNode } from 'react';
import { Link } from 'react-aria-components';
import { cn, EntityBadge, EntityTag, EntityTagType } from '@globalise/design';
import type { Period } from './indices/dateText';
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
  // The parts of the line under the title
  subline?: string[];
  children?: ReactNode;
};

/**
 * A row of a result list, as the design has it (glob-portal-infomodel#158): the badge of its type
 * with its dates under it, then the title and one more line. Every tab has the same.
 */
export default function Result({
  type, period, periodLabel, keepsRoomForPeriod = false, title, href, subline = [], children,
}: ResultProps): JSX.Element {
  const [begin, end] = period;
  return (
    <li className={classes.resultCard} data-test="result">
      <div className={cn(classes.aside, keepsRoomForPeriod && classes.roomForPeriod)}>
        <EntityBadge className={classes.badge} type={type} data-test="result-type">
          <EntityTag type={type}/>
          {type}
        </EntityBadge>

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
          {href ? <Link href={href} className={classes.titleLink}>{title}</Link> : title}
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
