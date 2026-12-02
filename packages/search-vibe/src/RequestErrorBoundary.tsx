import { type ReactNode, useCallback } from 'react';
import { CatchBoundary } from '@tanstack/react-router';
import { useSearchState } from '@knaw-huc/faceted-search-react';
import classes from './RequestErrorBoundary.module.css';

type RequestErrorBoundaryProps = {
  message: string;
  showReason?: boolean;
  children: ReactNode;
};

/**
 * Shows a failed request as a message in place, so the rest of the search stays usable.
 * Without it, the error replaces the whole page with the error page of the route.
 * The next search tries again.
 */
export default function RequestErrorBoundary({ message, showReason = false, children }: RequestErrorBoundaryProps) {
  const searchState = JSON.stringify(useSearchState());
  const errorComponent = useCallback(({ error }: { error: unknown }) => (
    <p role="alert" className={classes.requestError}>
      {message}
      {showReason && error instanceof Error && <span className={classes.reason}>{error.message}</span>}
    </p>
  ), [message, showReason]);

  return (
    <CatchBoundary getResetKey={() => searchState} errorComponent={errorComponent}>
      {children}
    </CatchBoundary>
  );
}
