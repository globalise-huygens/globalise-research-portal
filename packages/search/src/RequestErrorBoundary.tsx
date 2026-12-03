import { type ReactNode, useCallback, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CatchBoundary } from '@tanstack/react-router';
import { getRouteApi } from '@globalise/router';
import { isSearchMessage } from './elasticsearch/searchMessages';
import RequestError from './RequestError';

const route = getRouteApi('/search');

type RequestErrorBoundaryProps = {
  message: string;
  children: ReactNode;
};

/**
 * Shows a failed request as a message in place, so the rest of the search stays usable.
 * Without it, the error replaces the whole page with the error page of the route.
 * "Try again" sends the request again, and so does every later search: whatever changes in the
 * url, also the tab, the page and its size, which each ask for something else.
 */
export default function RequestErrorBoundary({ message, children }: RequestErrorBoundaryProps) {
  const shown = JSON.stringify(route.useSearch());

  const errorComponent = useCallback(({ error, reset }: { error: unknown; reset: () => void }) => (
    <FailedRequest error={error} message={message} onRetry={reset}/>
  ), [message]);

  return (
    <CatchBoundary getResetKey={() => shown} errorComponent={errorComponent}>
      {children}
    </CatchBoundary>
  );
}

function FailedRequest({ error, message, onRetry }: { error: unknown; message: string; onRetry: () => void }) {
  const queryClient = useQueryClient();

  // A failed request that is kept is shown again as failed, without asking the server. So it is
  // forgotten, once what asked for it is gone from the page: that is when this message is there
  useEffect(() => queryClient.removeQueries({
    type: 'inactive',
    predicate: (query) => query.state.status === 'error',
  }), [queryClient]);

  // An error with a message for the user says more than the general message
  return <RequestError message={isSearchMessage(error) ? error.message : message} onRetry={onRetry}/>;
}
