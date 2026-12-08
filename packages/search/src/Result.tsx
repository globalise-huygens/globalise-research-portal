import { ReactNode } from 'react';
import { Link } from 'react-aria-components';
import { EntityBadge, EntityTag, EntityTagType } from '@globalise/design';
import classes from './Result.module.css';


export type ResultProps = {
  type: EntityTagType;
  begin: string;
  end: string;
  title: string;
  href?: string;
  subline: ReactNode[];
  children: ReactNode;
};

export default function Result(
  { type, begin, end, title, href, subline, children }: ResultProps,
) {
  return (
    <li className={classes.resultCard}>
      <div className={classes.aside}>
        <EntityBadge className={classes.badge} type={type}>
          <EntityTag type={type}/>
          {type}
        </EntityBadge>

        <div className={classes.labels}>
          <span className={classes.label}>beginning of the begin</span>
          <span>{begin}</span>

          <span>-</span>

          <span className={classes.label}>end of the end</span>
          <span>{end}</span>
        </div>
      </div>

      <div className={classes.main}>
        <h2>
          <Link href={href} className={classes.titleLink}>{title}</Link>
        </h2>

        <ul className={classes.metadata}>
          {subline.map((item, idx) => <li key={idx}>{item}</li>)}
        </ul>

        {children}
      </div>
    </li>
  );
}
