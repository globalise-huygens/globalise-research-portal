import { useEffect, type ReactNode } from 'react';
import type { CanvasDocuments } from '@globalise/metadata';
import { CanvasHeaderLabel } from '../../CanvasHeaderLabel.tsx';
import { CanvasFooterLabel } from '../../CanvasFooterLabel.tsx';

type Props = {
  canvasId: string;
  canvasDocuments?: CanvasDocuments;
  isCurrentCanvas: boolean;
  children: ReactNode;
};

export function CanvasCard({
  canvasId,
  canvasDocuments,
  isCurrentCanvas,
  children,
}: Props) {
  return (
    <div style={{
      position: 'relative',
      margin: '0.5rem auto',
      maxWidth: '50rem',
      padding: '1rem',
      borderTop: '1px solid #eee',
      background: 'var(--color-parchment-50)',
      boxShadow: 'inset 0 0 0 1px var(--color-brand-white)',
    }}>
      <CanvasHeaderLabel
        canvasId={canvasId}
        canvasDocuments={canvasDocuments}
        isCurrent={isCurrentCanvas}
      />
      <CanvasFooterLabel canvasDocuments={canvasDocuments} isCurrent={isCurrentCanvas}/>
      {children}
    </div>
  );
}

type PlaceholderProps = {
  error: string | null;
  isLoading: boolean;
  children: ReactNode;
};

export function CanvasCardPlaceholder(
  { error, isLoading, children }: PlaceholderProps,
) {
  useEffect(() => {
    if (error && error !== 'No htr transcription') {
      console.error('Failed to load text for scan', error);
    }
  }, [error]);

  return (
    <div style={{
      padding: '1rem',
      color: 'grey',
      fontStyle: 'italic',
    }}>
      {toMessage()}
    </div>
  );

  function toMessage() {
    if (error === 'No htr transcription') {
      return 'No transcription for this scan.';
    }
    if (error) {
      return 'The text of this scan could not be loaded.';
    }
    if (isLoading) {
      return 'Loading...';
    }
    return children;
  }
}
