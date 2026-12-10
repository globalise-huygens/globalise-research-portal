import { useId, useRef, type RefObject } from 'react';
import { Button } from 'react-aria-components';
import {
  toggleTocDocument,
  setSelectedCanvas,
  setSelectedDocument,
  useIsTocDocumentExpanded,
  useSelectedCanvas,
} from '@globalise/common/document';
import { ExpandCollapseIcon, IconEntityDocument } from '@globalise/design';
import type { ManifestDocument } from './toToc';
import { TocDocumentMetadata } from './TocDocumentMetadata.tsx';
import { TocScan } from './TocScan.tsx';
import { useScrollToSelectedInToc } from './useScrollToSelectedInToc.ts';
import { useSyncSelectedScanInToc } from './useSyncSelectedScanInToc.ts';

export type TocDocumentProps = {
  document: ManifestDocument;
  isCurrent: boolean;
  listRef: RefObject<HTMLDivElement | null>;
};

export function TocDocument(
  { document, isCurrent, listRef }: TocDocumentProps,
) {
  const isExpanded = useIsTocDocumentExpanded(document.id);
  const { id: selectedCanvasId } = useSelectedCanvas();
  const contentId = useId();
  const articleRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const scanRef = useRef<HTMLButtonElement>(null);
  useSyncSelectedScanInToc({ isCurrent, listRef, headerRef, scanRef });
  useScrollToSelectedInToc({ isCurrent, isExpanded, listRef, articleRef, headerRef, scanRef });
  const firstScanNumber = document.scans[0].scanNumber;
  const lastScanNumber = document.scans.at(-1)!.scanNumber;

  return (
    <article
      ref={articleRef}
      className="toc-document"
      data-current={isCurrent}
    >
      <div ref={headerRef} className="header" tabIndex={-1}>
        <IconEntityDocument className="document-icon" aria-hidden="true"/>
        <Button
          className="document-title"
          aria-current={isCurrent || undefined}
          onPress={() => {
            setSelectedDocument(document.id);
            setSelectedCanvas(document.scans[0].canvasId, 'external');
          }}
        >
          {document.label}
        </Button>
        <Button
          className="document-toggle"
          aria-label={`${isExpanded ? 'Collapse' : 'Expand'} details for ${document.label}`}
          aria-expanded={isExpanded}
          aria-controls={isExpanded ? contentId : undefined}
          onPress={() => toggleTocDocument(document.id)}
        >
          <ExpandCollapseIcon isExpanded={isExpanded} className="disclosure-icon"/>
        </Button>
        <small>
          {isCurrent && 'Current document · '}
          {document.scans.length} scan{document.scans.length === 1 ? '' : 's'}:
          {' '}{firstScanNumber}
          {firstScanNumber !== lastScanNumber && `–${lastScanNumber}`}
        </small>
      </div>

      {isExpanded && (
        <div id={contentId}>
          <TocDocumentMetadata document={document}/>
          <div className="scans">
            {document.scans.map((scan) => {
              const isSelected = isCurrent && scan.canvasId === selectedCanvasId;
              return (
                <TocScan
                  key={scan.canvasId}
                  scan={scan}
                  documentId={document.id}
                  isSelected={isSelected}
                  scanRef={isSelected ? scanRef : undefined}
                />
              );
            })}
          </div>
        </div>
      )}
    </article>
  );
}
