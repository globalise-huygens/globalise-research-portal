import { useContext, useState } from 'react';
import { Popover, ToolButton } from '@globalise/design';
import { ManifestViewerComponentsContext } from './ManifestViewerComponentsContext.ts';

export type ErrorMessage = {
  message: string;
};

export function ManifestError() {
  const { error } = useContext(ManifestViewerComponentsContext);
  const [isDismissed, setIsDismissed] = useState(false);

  if (!error || isDismissed) {
    return null;
  }

  return (
    <Popover className="manifest-error" role="alert" variant="warning">
      <span>{error.message}</span>
      <ToolButton size="compact" onPress={() => setIsDismissed(true)}>Dismiss</ToolButton>
    </Popover>
  );
}
