import { noAnswerMessage } from '../elasticsearch/searchMessages';

/** How long the page waits for an answer before it says that there is none: its retries included */
export const timeLimit = 10_000;

// A request that did not reach the server is sent again by itself, for a network that dropped for
// a moment. `fetch` fails with a TypeError then; an error that the server answered with is another
// kind of error, and the same request would get it again
const retries = 2;
const retryDelay = 1000;
const didNotArrive = (error: unknown) => error instanceof TypeError;

type Ask<Answer> = (signal: AbortSignal) => Promise<Answer>;

/**
 * For the options of a query whose `queryFn` asks with `withinTimeLimit`. TanStack Query does not
 * retry: there every retry would start its own ten seconds. And it asks also when the browser
 * says that it is offline: it would wait for the network without a word, where a request that
 * fails says so.
 */
export const askedWithinTimeLimit = { retry: false, networkMode: 'always' } as const;

/**
 * Asks the server, and asks again when the request did not arrive, all within the time limit:
 * after ten seconds the request is stopped and fails with a message for the user. So the page never waits longer
 * than that without saying something, whatever the cause: the network, the server, or a search
 * that the search server does not stop itself. `ask` gets the signal that stops its request;
 * `cancelled` is the signal of a query whose answer is no longer wanted, which stops it too.
 *
 * The retries are here and not left to TanStack Query: `askedWithinTimeLimit` goes with this
 * function in the options of a query.
 */
export async function withinTimeLimit<Answer>(ask: Ask<Answer>, cancelled?: AbortSignal): Promise<Answer> {
  const stop = new AbortController();
  const stopped = new Promise<never>((_resolve, reject) => {
    stop.signal.addEventListener('abort', () => reject(stop.signal.reason as Error));
  });
  cancelled?.addEventListener('abort', () => stop.abort(cancelled.reason), { once: true });
  const timer = setTimeout(() => stop.abort(new Error(noAnswerMessage)), timeLimit);
  try {
    return await Promise.race([askAgainAfterFailure(ask, stop.signal), stopped]);
  } finally {
    clearTimeout(timer);
  }
}

async function askAgainAfterFailure<Answer>(ask: Ask<Answer>, stopped: AbortSignal): Promise<Answer> {
  for (let failures = 0; ; failures++) {
    try {
      return await ask(stopped);
    } catch (error) {
      if (stopped.aborted || !didNotArrive(error) || failures === retries) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, retryDelay));
      if (stopped.aborted) {
        throw error;
      }
    }
  }
}
