import { type ReactNode, useCallback } from 'react';
import { Button } from 'react-aria-components';
import { useQueryClient } from '@tanstack/react-query';
import { CatchBoundary } from '@tanstack/react-router';
import { useSearchState } from '@knaw-huc/faceted-search-react';
import classes from './RequestErrorBoundary.module.css';

type RequestErrorBoundaryProps = {
  message: string;
  children: ReactNode;
};

/**
 * Shows a failed request as a message in place, so the rest of the search stays usable.
 * Without it, the error replaces the whole page with the error page of the route.
 * "Try again" sends the request again, and so does every later search.
 */
export default function RequestErrorBoundary({ message, children }: RequestErrorBoundaryProps) {
  const queryClient = useQueryClient();
  const searchState = JSON.stringify(useSearchState());

  // A failed request that is kept is shown again as failed, without asking the server:
  const forgetFailedRequests = useCallback(() => queryClient.removeQueries({
    type: 'inactive',
    predicate: (query) => query.state.status === 'error',
  }), [queryClient]);

  const errorComponent = useCallback(({ reset }: { reset: () => void }) => (
    <p role="alert" className={classes.requestError}>
      {message}
      <Button className={classes.retry} onPress={reset}>Try again</Button>
    </p>
  ), [message]);

  return (
    <CatchBoundary getResetKey={() => searchState} errorComponent={errorComponent} onCatch={forgetFailedRequests}>
      {children}
    </CatchBoundary>
  );
}
