import { JSX, ReactNode } from 'react';
import { Link } from 'react-aria-components';
import classes from './Result.module.css';

export type ResultProps = {
  // When it is from. A result without a date keeps the room for it, so that the titles stay in line
  date?: string;
  title: string;
  // Where the title leads: the object card of a record, the viewer for a document
  href?: string;
  // The parts of the line under the title
  subline?: string[];
  children?: ReactNode;
};

/** A row of a result list. Every tab has the same: the date, the title and one more line */
export default function Result({ date, title, href, subline = [], children }: ResultProps): JSX.Element {
  return (
    <li className={classes.resultCard} data-test="result">
      <div className={classes.date} data-test="result-date">{date}</div>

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
