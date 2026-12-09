import { useContext, useEffect, useState } from 'react';
import { VisuallyHidden } from 'react-aria-components';
import { copyMessages, copyToClipboard, IconCopy, type CopyResult } from '@globalise/design';
import { TOP_BAR_BUTTON } from './buttonClasses';
import { TooltipIconButton } from './TooltipIconButton';
import { ManifestViewerComponentsContext } from './ManifestViewerComponentsContext.ts';

export type ShareLink = {
  href: string;
  label: string;
};

const copyMessageDuration = 2000;

export function ManifestShareButton() {
  const { share: link } = useContext(ManifestViewerComponentsContext);
  const [status, setStatus] = useState<CopyResult>();
  const message = status && copyMessages[status];

  useEffect(hideMessageAfterDuration, [status]);

  if (!link) {
    return null;
  }

  async function copyLink(href: string) {
    setStatus(await copyToClipboard(href));
  }

  function hideMessageAfterDuration() {
    if (!status) {
      return;
    }
    const timeout = setTimeout(() => setStatus(undefined), copyMessageDuration);
    return () => clearTimeout(timeout);
  }

  return (
    <>
      <TooltipIconButton
        aria-label={link.label}
        tooltip={message ?? link.label}
        isTooltipOpen={message ? true : undefined}
        className={TOP_BAR_BUTTON}
        icon={<IconCopy className="toolbar-icon" />}
        onPress={() => void copyLink(link.href)}
      />
      <VisuallyHidden role="status">{message}</VisuallyHidden>
    </>
  );
}
