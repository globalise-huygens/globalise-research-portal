import { useState } from 'react';

export type ScanThumbnailProps = {
  src: string;
  fallbackSrc?: string;
  width?: number;
  height?: number;
};

/** Natural scan proportions and the shared TOC hover/selection marker. */
export function ScanThumbnail({ src, fallbackSrc, width, height }: ScanThumbnailProps) {
  const [failedSources, setFailedSources] = useState<string[]>([]);
  const currentSource = [src, fallbackSrc].find((source) => source && !failedSources.includes(source));
  if (!currentSource) {
    return null;
  }
  return <span className="scan-thumbnail">
    <img src={currentSource} alt="" loading="lazy" decoding="async"
      width={width} height={height}
      onError={() => setFailedSources((current) => [...current, currentSource])} />
  </span>;
}
