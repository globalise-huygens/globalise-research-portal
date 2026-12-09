import { useEffect } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import { getErrorMessage } from '@globalise/common';
import { toast } from '@globalise/design';

const intro = 'An error occurred: ';

export function useErrorToasts(queryClient: QueryClient) {
  useEffect(() => {
    const showToast = (error: unknown) => toast(intro + getErrorMessage(error));
    const onRejection = (event: PromiseRejectionEvent) => showToast(event.reason);
    window.addEventListener('unhandledrejection', onRejection);

    const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
      if (event.type === 'updated' && event.action.type === 'error') {
        showToast(event.action.error);
      }
    });

    return () => {
      window.removeEventListener('unhandledrejection', onRejection);
      unsubscribe();
    };
  }, [queryClient]);
}
