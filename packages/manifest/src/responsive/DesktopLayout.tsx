import {
  useSidebarSettings,
  setSidebarSettings,
} from '@globalise/common/document';
import {
  IconLeftPanelClose,
  IconLeftPanelOpen,
  IconScan,
  IconSwap,
  IconTranscription,
  Toggle,
  ToggleGroup,
  Tooltip,
} from '@globalise/design';
import * as React from 'react';
import type { ManifestLayoutProps } from '../layout';
import { TOP_BAR_BUTTON } from '../layout/buttonClasses';
import { CollapsedMetadataRail } from '../layout/CollapsedMetadataRail';
import { ExpandedMetadataSidebar } from '../layout/ExpandedMetadataSidebar';
import { ManifestShareButton } from '../layout/ManifestShareButton';
import { ManifestContentWarning } from '../layout/ManifestContentWarning';
import { ManifestEntityHighlightMenu } from '../layout/ManifestEntityHighlightMenu';
import { ManifestEventsToggle } from '../layout/ManifestEventsToggle';
import { ManifestLayoutElementsToggle } from '../layout/ManifestLayoutElementsToggle';
import { ManifestTopLeft } from '../layout/ManifestTopLeft';
import { SplitPaneLayout } from '../layout';
import { TooltipIconButton } from '../layout/TooltipIconButton';
import { ViewerPane } from './ViewerPane';

export function DesktopLayout({
  topCenter,
  topRight,
  scan,
  transcription,
  bottom,
}: ManifestLayoutProps) {
  const sidebar = useSidebarSettings();
  const isSidebarExpanded = sidebar.isExpanded;
  const expandedSections = new Set(sidebar.sections);
  const [isScanVisible, setIsScanVisible] = React.useState(true);
  const [isTextVisible, setIsTextVisible] = React.useState(true);
  const [isViewerOrderSwapped, setIsViewerOrderSwapped] =
    React.useState(false);
  const toggleSidebarSection = (sectionId: string) => {
    setSidebarSettings((current) => ({
      ...current,
      sections: current.sections.includes(sectionId)
        ? current.sections.filter((id) => id !== sectionId)
        : [...current.sections, sectionId],
    }));
  };

  const expandSidebarSection = (sectionId: string) => {
    setSidebarSettings((current) => ({
      isExpanded: true,
      sections: [...new Set([...current.sections, sectionId])],
    }));
  };

  const scanPane = isScanVisible ? (
    <ViewerPane type="scan" isBordered={isTextVisible}>
      {scan}
    </ViewerPane>
  ) : null;
  const transcriptionPane = isTextVisible ? (
    <ViewerPane type="transcription">{transcription}</ViewerPane>
  ) : null;

  const selectedKeys = new Array<string>();
  if (isScanVisible) {
    selectedKeys.push('scan');
  }
  if (isTextVisible) {
    selectedKeys.push('text');
  }
  const splitPanes: [React.ReactNode, React.ReactNode] = isViewerOrderSwapped
    ? [
      <ViewerPane key="transcription" type="transcription" isBordered>
        {transcription}
      </ViewerPane>,
      <ViewerPane key="scan" type="scan">{scan}</ViewerPane>,
    ]
    : [
      <ViewerPane key="scan" type="scan" isBordered>{scan}</ViewerPane>,
      <ViewerPane key="transcription" type="transcription">
        {transcription}
      </ViewerPane>,
    ];

  return (
    <div className="gds manifest-viewer" data-layout="desktop">
      <div
        className="frame"
        data-sidebar-expanded={isSidebarExpanded ? 'true' : 'false'}
      >
        <div
          id="document-detail-sidebar"
          className="sidebar"
          data-expanded={isSidebarExpanded ? 'true' : 'false'}
        >
          {isSidebarExpanded ? (
            <ExpandedMetadataSidebar
              expandedSections={expandedSections}
              onToggleSection={toggleSidebarSection}
            />
          ) : (
            <CollapsedMetadataRail onExpandSection={expandSidebarSection} />
          )}
        </div>

        <div className="main">
          <header className="top-bar">
            <div className="top-bar-group left">
              <TooltipIconButton
                aria-controls="document-detail-sidebar"
                aria-expanded={isSidebarExpanded}
                aria-label={
                  isSidebarExpanded ? 'Close sidebar' : 'Open sidebar'
                }
                tooltip={isSidebarExpanded ? 'Hide sidebar' : 'Show sidebar'}
                isActive={isSidebarExpanded}
                className={TOP_BAR_BUTTON}
                icon={isSidebarExpanded
                  ? <IconLeftPanelClose aria-hidden="true" className="toolbar-icon" />
                  : <IconLeftPanelOpen aria-hidden="true" className="toolbar-icon" />}
                onPress={() => setSidebarSettings((current) => ({
                  ...current,
                  isExpanded: !current.isExpanded,
                }))}
              />

              <span className="top-bar-divider">
                |
              </span>

              <ManifestTopLeft />

              <ToggleGroup
                aria-label="Primary viewer mode controls"
                selectionMode="multiple"
                selectedKeys={selectedKeys}
                onSelectionChange={(keys) => {
                  const next = new Set(Array.from(keys).map(String));
                  if (next.size === 0) {
                    return;
                  }
                  setIsScanVisible(next.has('scan'));
                  setIsTextVisible(next.has('text'));
                }}
              >
                <Tooltip
                  label={isScanVisible ? 'Hide scan viewer' : 'Show scan viewer'}
                >
                  <Toggle
                    id="scan"
                    aria-label={
                      isScanVisible ? 'Close scan viewer' : 'Open scan viewer'
                    }
                    icon={
                      <IconScan className="segmented-icon" />
                    }
                  >
                    Scan
                  </Toggle>
                </Tooltip>
                <Tooltip
                  label={isTextVisible
                    ? 'Hide transcription viewer'
                    : 'Show transcription viewer'}
                >
                  <Toggle
                    id="text"
                    aria-label={
                      isTextVisible
                        ? 'Close transcription viewer'
                        : 'Open transcription viewer'
                    }
                    icon={
                      <IconTranscription className="segmented-icon" />
                    }
                  >
                    Text
                  </Toggle>
                </Tooltip>
              </ToggleGroup>

              <TooltipIconButton
                aria-label="Swap scan and transcription viewer"
                tooltip="Swap scan and transcription viewer"
                isDisabled={!isScanVisible || !isTextVisible}
                className={TOP_BAR_BUTTON}
                icon={
                  <IconSwap className="toolbar-icon" />
                }
                onPress={() => setIsViewerOrderSwapped((v) => !v)}
              />
            </div>

            <div className="top-bar-center">
              <ManifestContentWarning />
              {topCenter}
            </div>

            <div className="top-bar-group right">
              <ManifestEntityHighlightMenu />
              <ManifestEventsToggle />
              <ManifestLayoutElementsToggle />
              {topRight}
              <ManifestShareButton />
            </div>
          </header>

          <main className="body">
            {isScanVisible && isTextVisible ? (
              <div className="split-viewer">
                <SplitPaneLayout>
                  {splitPanes}
                </SplitPaneLayout>
              </div>
            ) : (
              (scanPane ?? transcriptionPane)
            )}
          </main>

          <footer className="bottom-bar">
            {bottom}
          </footer>
        </div>
      </div>
    </div>
  );
}
