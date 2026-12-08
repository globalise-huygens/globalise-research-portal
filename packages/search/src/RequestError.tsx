import { ToolButton } from '@globalise/design';
import classes from './RequestError.module.css';

/**
 * Tells that a request failed, with a way to send it again. In the colour that the viewer has
 * for an error (the `warning` of the design package\'s `Popover`), with a button as the "Dismiss"
 * of the viewer\'s error.
 */
export default function RequestError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <p role="alert" className={classes.requestError}>
      {message}
      <ToolButton size="compact" className={classes.retry} onPress={onRetry}>Try again</ToolButton>
    </p>
  );
}
