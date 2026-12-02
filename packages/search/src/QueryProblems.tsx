import type { QueryDiagnostic } from '@knaw-huc/searchfield';
import classes from './QueryProblems.module.css';

const labels = { error: 'Error', warning: 'Note' };

/**
 * The problems of the query in the search bar, under the bar. With an error the search is not run;
 * a warning says that the query is searched in another way than it reads.
 */
export default function QueryProblems({ id, problems, className = '' }: {
  id: string;
  problems: QueryDiagnostic[];
  className?: string;
}) {
  // The same message once, also when it applies to more than one place in the query
  const messages = new Map(problems.map(({ message, severity }) => [message, severity]));
  if (messages.size === 0) {
    return null;
  }

  return (
    <ul id={id} role="alert" data-test="query-problems" className={`${classes.queryProblems} ${className}`}>
      {[...messages].map(([message, severity]) => (
        <li key={message} className={classes[severity]} data-severity={severity}>
          <span className={classes.label}>{labels[severity]}</span>
          {' '}
          {message}
        </li>
      ))}
    </ul>
  );
}
