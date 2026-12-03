import { isSearchMessage } from '../elasticsearch/searchMessages';

/**
 * For `retry`: a failed request is sent again, three times at most. Not a search that was stopped
 * for taking too long: it takes as long the next time.
 */
export const retryUnlessStopped = (failureCount: number, error: unknown) => !isSearchMessage(error) && failureCount < 3;
