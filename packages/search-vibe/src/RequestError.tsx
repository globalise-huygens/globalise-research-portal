import { Button } from 'react-aria-components';
import classes from './RequestError.module.css';

/** Tells that a request failed, with a way to send it again */
export default function RequestError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <p role="alert" className={classes.requestError}>
      {message}
      <Button className={classes.retry} onPress={onRetry}>Try again</Button>
    </p>
  );
}
