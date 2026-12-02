import {
  useIsLayoutElementsVisible,
  useTranscriptionMode,
} from '@globalise/common/document';
import { ManifestReadingToolbar } from '../responsive/ManifestReadingToolbar';
import {
  ManifestDiplomaticViewer,
} from './diplomatic/ManifestDiplomaticViewer.tsx';
import {
  ManifestLineByLineViewer,
} from './normalized/ManifestLineByLineViewer.tsx';
import {
  ManifestTranslationViewer,
} from './translation/ManifestTranslationViewer.tsx';
import {
  ManifestTranscriptionControls,
} from './ManifestTranscriptionControls.tsx';

type Props = {
  onCanvasChange: (canvasId: string) => void;
};

export function ManifestTranscriptionViewer({
  onCanvasChange,
}: Props) {
  const transcriptionMode = useTranscriptionMode();
  const showLayoutElements = useIsLayoutElementsVisible();
  
  return (
    <div className="transcription-viewer">
      <ManifestReadingToolbar
        showClassifiedHighlightControls={transcriptionMode !== 'translation'}
      >
        <ManifestTranscriptionControls />
      </ManifestReadingToolbar>
      {transcriptionMode === 'line-by-line' && (
        <ManifestLineByLineViewer
          showLayoutElements={showLayoutElements}
          onCanvasChange={onCanvasChange}
        />
      )}
      {transcriptionMode === 'diplomatic' && (
        <ManifestDiplomaticViewer
          showLayoutElements={showLayoutElements}
          onCanvasChange={onCanvasChange}
        />
      )}
      {transcriptionMode === 'translation' && (
        <ManifestTranslationViewer 
          onCanvasChange={onCanvasChange}
        />
      )}
    </div>
  );
}
