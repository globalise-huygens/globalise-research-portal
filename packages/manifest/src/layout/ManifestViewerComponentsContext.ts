import { createContext, type ReactNode } from 'react';
import type { ShareLink } from './ManifestShareButton';

export type ManifestViewerComponents = {
  topLeft?: ReactNode;
  share?: ShareLink;
};

export const ManifestViewerComponentsContext = createContext<ManifestViewerComponents>({});
