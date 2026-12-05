import { createContext, type ReactNode } from 'react';
import type { ErrorMessage } from './ManifestError';
import type { ShareLink } from './ManifestShareButton';

export type ManifestViewerComponents = {
  topLeft?: ReactNode;
  error?: ErrorMessage;
  share?: ShareLink;
  onClose?: () => void;
};

export const ManifestViewerComponentsContext = createContext<ManifestViewerComponents>({});
