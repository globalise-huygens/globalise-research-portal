import * as React from 'react';
import {
  IconInventory,
  IconTableOfContent,
} from '@globalise/design';
import { ReactNode } from 'react';
import { useManifest } from '@knaw-huc/osd-iiif-viewer';
import { findMetadataValue } from '@globalise/metadata';

export type SidebarId = 'inventory' | 'toc' | 'entities' | 'events';

export type SidebarPanel = {
  id: SidebarId
  icon: ReactNode,
  label: string,
  shortLabel: string,
  description: string,
  railLabel?: string,
  badge?: string
};

const sidebarPanels: SidebarPanel[] = [
  {
    id: 'inventory',
    label: 'Inventory',
    shortLabel: 'Inventory',
    description:
      'View this inventory’s metadata and its place in the archive hierarchy',
    icon: <IconInventory className="sidebar-icon" />,
  },
  {
    id: 'toc',
    label: 'Table of Contents',
    shortLabel: 'Contents',
    description:
      'Browse the documents in this inventory in archival order. Select a document to explore its metadata and scans',
    icon: <IconTableOfContent className="sidebar-icon" />,
  },
  /* Hidden until tag panels have content.
  {
    id: 'entities',
    label: 'Entity tags',
    shortLabel: 'Entities',
    description:
      'Explore words and phrases recognised in the current document and linked, where possible, to people, places, dates, objects, and other concepts',
    icon: <IconEntities className="sidebar-icon" />,
  },
  {
    id: 'events',
    label: 'Event tags',
    shortLabel: 'Events',
    description:
      'Explore actions and events recognised in the current document. Use these tags to find related passages',
    icon: <IconEvents className="sidebar-icon" />,
  },
  */
];

export function useSidebarPanels(): SidebarPanel[] {
  const inventoryNumber = useInventoryNumber();
  return sidebarPanels.map((panel) => panel.id === 'inventory'
    ? { ...panel, badge: inventoryNumber, railLabel: inventoryNumber }
    : panel);
}

function useInventoryNumber(): string | undefined {
  const { vault, id, isReady } = useManifest();
  const manifest = isReady ? vault.get({ id, type: 'Manifest' }) : undefined;
  return manifest && findMetadataValue(manifest.metadata, 'Inventory number', 'Inventarisnummer');
}
