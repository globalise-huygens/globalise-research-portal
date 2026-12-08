import { ScanThumbnail } from '@globalise/design';
import type { RefObject } from 'react';
import { setSelectedCanvas, setSelectedDocument } from '@globalise/common/document';
import type { ManifestScan } from './toToc';

export type TocScanProps = {
  scan: ManifestScan;
  documentId: string;
  isSelected: boolean;
  scanRef?: RefObject<HTMLButtonElement | null>;
};

export function TocScan(
  { scan, documentId, isSelected, scanRef }: TocScanProps,
) {
  const thumbnail = scan.thumbnailUrl && (
    <ScanThumbnail
      src={scan.thumbnailUrl}
      width={scan.width}
      height={scan.height}
    />
  );

  return (
    <button
      ref={scanRef}
      type="button"
      className="toc-card scan-thumbnail-row"
      aria-current={isSelected ? 'true' : undefined}
      onClick={() => {
        setSelectedDocument(documentId);
        setSelectedCanvas(scan.canvasId, 'external');
      }}
    >
      <span className="layout" data-thumbnail={!!thumbnail}>
        {thumbnail && <span className="thumbnail">{thumbnail}</span>}
        <span className="scan-details">
          <span className="toc-heading">Scan {scan.scanNumber}</span>
          {scan.pageMetadata.map((property) => (
            <span className="scan-property" key={property.label}>
              {property.label}: {property.value}
            </span>
          ))}
        </span>
      </span>
    </button>
  );
}
