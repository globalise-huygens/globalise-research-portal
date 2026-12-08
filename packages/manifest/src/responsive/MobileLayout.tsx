import {
  type MobilePanelView,
  type MobileSettings,
  setMobileSettings,
  setTranscriptionMode,
  type TranscriptionMode,
  useMobileSettings,
  useSearchHitCount,
  useTranscriptionMode,
} from '@globalise/common/document';
import {
  IconScan,
  IconSetting,
  IconTranscriptionDiplomatic,
  IconTranscriptionNormalised,
  ToolButton,
  TranslateIcon,
} from '@globalise/design';
import { MetadataPanel, TocPanel } from '@globalise/metadata';
import * as React from 'react';
import { Button as AriaButton } from 'react-aria-components';
import type { ManifestLayoutProps } from '../layout';
import { ManifestCloseButton } from '../layout/ManifestCloseButton';
import { ManifestShareButton } from '../layout/ManifestShareButton';
import { ManifestContentWarning } from '../layout/ManifestContentWarning';
import { ManifestError } from '../layout/ManifestError';
import { ManifestTopLeft } from '../layout/ManifestTopLeft';
import { type SidebarPanel, useSidebarPanels } from '../layout/useSidebarPanels';
import { ReadingLayoutContext } from './ReadingLayout';
import { ScanNavigationHandle } from './ScanNavigationHandle';
import { ViewerPane } from './ViewerPane';

type MobilePanel = SidebarPanel & { id: MobilePanelView };

type MenuItem = {
  mobile: Partial<MobileSettings>;
  transcriptionMode?: TranscriptionMode;
  label: string;
  description: string;
  icon: React.ReactNode;
};

const readingAreaId = 'manifest-reading-area';
const scanNavigationId = 'manifest-scan-navigation';
const mobilePanelViews: MobilePanelView[] = ['toc', 'inventory'];

const mobileViewerMenuItems: MenuItem[] = [
  {
    description: 'Scan viewer',
    label: 'Scan',
    mobile: { selectedView: 'viewer', selectedManifestView: 'scan' },
    icon: <IconScan/>,
  },
  {
    description: 'Diplomatic transcription',
    label: 'Diplomatic',
    mobile: { selectedView: 'viewer', selectedManifestView: 'text' },
    transcriptionMode: 'diplomatic',
    icon: <IconTranscriptionDiplomatic/>,
  },
  {
    description: 'Normalized transcription',
    label: 'Normalized',
    mobile: { selectedView: 'viewer', selectedManifestView: 'text' },
    transcriptionMode: 'line-by-line',
    icon: <IconTranscriptionNormalised/>,
  },
  {
    description: 'Translation',
    label: 'Translation',
    mobile: { selectedView: 'viewer', selectedManifestView: 'text' },
    transcriptionMode: 'translation',
    icon: <TranslateIcon/>,
  },
];

export function MobileLayout({
  topCenter,
  topRight,
  scan,
  transcription,
  bottom,
}: ManifestLayoutProps) {
  const mobilePanels = useMobilePanels();
  const menuItems = [...mobileViewerMenuItems, ...mobilePanels.map(toMenuItem)];
  const { selectedView, selectedManifestView } = useMobileSettings();
  const hitCount = useSearchHitCount();
  const transcriptionMode = useTranscriptionMode();
  const [isToolsOpen, setIsToolsOpen] = React.useState(false);
  const [isScanNavigationOpen, setIsScanNavigationOpen] = React.useState(false);
  const [previousHitCount, setPreviousHitCount] = React.useState(0);
  const toolsId = React.useId();
  const toolsButtonRef = React.useRef<HTMLButtonElement>(null);
  const panel = mobilePanels.find((panel) => panel.id === selectedView);

  if (hitCount !== previousHitCount) {
    setIsScanNavigationOpen(hitCount > 0);
    setPreviousHitCount(hitCount);
  }

  function isSelected(item: MenuItem) {
    const {
      selectedView: itemView,
      selectedManifestView: itemManifestView,
    } = item.mobile;
    const {
      transcriptionMode: itemMode,
    } = item;

    if (itemView !== selectedView) {
      return false;
    }
    if (itemManifestView && itemManifestView !== selectedManifestView) {
      return false;
    }
    if (itemMode && itemMode !== transcriptionMode) {
      return false;
    }
    return true;
  }

  function select(item: MenuItem) {
    setIsToolsOpen(false);
    const isViewer = item.mobile.selectedView === 'viewer';
    setIsScanNavigationOpen((isOpen) => isOpen && isViewer);
    setMobileSettings(item.mobile);
    if (item.transcriptionMode) {
      setTranscriptionMode(item.transcriptionMode);
    }
  }

  function closeTools() {
    setIsToolsOpen(false);
    toolsButtonRef.current?.focus();
  }

  return (
    <div
      data-navigation-open={isScanNavigationOpen || undefined}
      className="gds manifest-viewer"
      data-layout="mobile"
    >
      <div className="frame">
        <div className="main">
          <header className="top-bar">
            <div className="top-bar-group left">
              <AriaButton ref={toolsButtonRef} className="mobile-tools-button"
                aria-label="Reading tools" aria-expanded={isToolsOpen} aria-controls={toolsId}
                isDisabled={!!panel} onPress={() => setIsToolsOpen((open) => !open)}>
                <IconSetting aria-hidden="true" />Tools
              </AriaButton>
              <ManifestTopLeft />
            </div>

            <div className="top-bar-center">
              <ManifestContentWarning iconOnly />
              {topCenter}
            </div>

            <div className="top-bar-group right">
              {topRight}
              <ManifestShareButton />
              <ManifestCloseButton />
            </div>
          </header>

          <main className="body" id={readingAreaId}>
            <ManifestError />
            <ReadingLayoutContext.Provider value={{ scanFit: 'width', tools: { id: toolsId, isOpen: isToolsOpen, onClose: closeTools } }}>
              <div className="mobile-reader" data-covered={!!panel || undefined} aria-hidden={!!panel} inert={!!panel}>
                <ViewerPane key={selectedManifestView} type={selectedManifestView === 'text' ? 'transcription' : 'scan'}>
                  {selectedManifestView === 'text' ? transcription : scan}
                </ViewerPane>
              </div>
            </ReadingLayoutContext.Provider>
            {panel && <InformationPanel panel={panel} />}
          </main>

          <footer className="bottom-bar">
            {!panel && <ScanNavigationHandle
              controls={scanNavigationId}
              isOpen={isScanNavigationOpen}
              onOpenChange={setIsScanNavigationOpen} />
            }
            <div
              className="scan-navigation"
              id={scanNavigationId}
              hidden={!isScanNavigationOpen}
            >
              {bottom}
            </div>
            <nav className="mobile-information-menu" aria-label="Viewer information">
              {menuItems.map((item) => {
                const selected = isSelected(item);
                return (
                  <ToolButton
                    key={item.label}
                    size="touch"
                    icon={<span aria-hidden="true">{item.icon}</span>}
                    isActive={selected}
                    aria-label={item.description}
                    aria-pressed={selected}
                    aria-controls={readingAreaId}
                    onPress={() => select(item)}
                  >
                    {item.label}
                  </ToolButton>
                );
              })}
            </nav>
          </footer>
        </div>
      </div>
    </div>
  );
}

function useMobilePanels(): MobilePanel[] {
  const sidebarPanels = useSidebarPanels();
  return mobilePanelViews.flatMap((view) => sidebarPanels.filter((panel): panel is MobilePanel => panel.id === view));
}

function InformationPanel({ panel }: { panel: MobilePanel }) {
  return <section className="mobile-information" aria-label={panel.label}>
    <h2>{panel.label}</h2>
    {panel.id === 'toc' ? <TocPanel /> : <MetadataPanel />}
  </section>;
}

function toMenuItem({ id, shortLabel, label, icon }: MobilePanel): MenuItem {
  return { mobile: { selectedView: id }, label: shortLabel, description: label, icon };
}
