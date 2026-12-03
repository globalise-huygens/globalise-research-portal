import {
  IconReset,
  IconTranscriptionDiplomatic,
  IconTranscriptionNormalised,
  IconZoomIn,
  IconZoomOut,
  Toggle,
  ToggleGroup,
  Tooltip,
  TranslateIcon,
} from '@globalise/design';
import {
  setTranscriptionScale,
  setTranscriptionMode,
  useTranscriptionScale,
  useTranscriptionMode,
} from '@globalise/common/document';
import { useState } from 'react';
import { TooltipIconButton } from '../layout/TooltipIconButton';

const MIN_ZOOM_PERCENT = 30;
const MAX_ZOOM_PERCENT = 200;

export function ManifestTranscriptionControls() {
  const transcriptionMode = useTranscriptionMode();
  const transcriptionScale = useTranscriptionScale();
  const [zoomInput, setZoomInput] = useState<string | null>(null);
  const zoomInputValue = zoomInput ?? String(transcriptionScale);

  function applyZoomPercent(value: number) {
    const nextZoomPercent = Math.min(
      Math.max(value, MIN_ZOOM_PERCENT),
      MAX_ZOOM_PERCENT,
    );
    setTranscriptionScale(nextZoomPercent);
    setZoomInput(null);
  }

  function commitZoomInput() {
    const parsed = Number.parseInt(zoomInputValue, 10);
    if (Number.isNaN(parsed)) {
      setZoomInput(null);
      return;
    }
    applyZoomPercent(parsed);
  }

  function handleZoomInputChange(value: string) {
    const nextValue = value.replace(/[^\d]/g, '').slice(0, 3);
    const parsed = Number.parseInt(nextValue, 10);
    setZoomInput(nextValue);
    if (
      !Number.isNaN(parsed) &&
      parsed >= MIN_ZOOM_PERCENT &&
      parsed <= MAX_ZOOM_PERCENT
    ) {
      setTranscriptionScale(parsed);
    }
  }

  return (
    <div className="transcription-toolbar">
      <ToggleGroup
        aria-label="Transcription mode controls"
        className="transcription-mode-group"
        selectionMode="single"
        selectedKeys={[transcriptionMode]}
        size="compact"
      >
        <Tooltip label="Line by line transcription">
          <Toggle
            id="line-by-line"
            aria-label="Line by line transcription"
            className="transcription-mode-item"
            icon={
              <IconTranscriptionNormalised className="transcription-mode-icon" />
            }
            onPress={() => setTranscriptionMode('line-by-line')}
            size="compact"
          />
        </Tooltip>
        <Tooltip label="Diplomatic transcription">
          <Toggle
            id="diplomatic"
            data-test="show-diplomatic-view"
            aria-label="Diplomatic transcription"
            className="transcription-mode-item"
            icon={
              <IconTranscriptionDiplomatic className="transcription-mode-icon" />
            }
            onPress={() => setTranscriptionMode('diplomatic')}
            size="compact"
          />
        </Tooltip>
        <Tooltip label="Translation">
          <Toggle
            id="translation"
            aria-label="Translation"
            className="transcription-mode-item"
            icon={
              <TranslateIcon className="transcription-mode-icon" />
            }
            onPress={() => setTranscriptionMode('translation')}
            size="compact"
          />
        </Tooltip>
      </ToggleGroup>
      <div className="zoom-controls">
        <TooltipIconButton
          aria-label="Zoom out transcription"
          tooltip="Decrease transcription size"
          icon={<IconZoomOut />}
          onPress={() => applyZoomPercent(transcriptionScale - 10)}
          size="compact"
        />
        <label className="zoom-field">
          <input
            aria-label="Transcription zoom percentage, 30 to 200"
            className="zoom-input"
            inputMode="numeric"
            maxLength={3}
            pattern="[0-9]*"
            type="text"
            value={zoomInputValue}
            onBlur={commitZoomInput}
            onChange={(event) => {
              handleZoomInputChange(event.currentTarget.value);
            }}
            onFocus={(event) => event.currentTarget.select()}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                commitZoomInput();
              }
            }}
          />
          <span
            aria-hidden="true"
            className="zoom-suffix"
          >
            %
          </span>
        </label>
        <TooltipIconButton
          aria-label="Zoom in transcription"
          tooltip="Increase transcription size"
          icon={<IconZoomIn />}
          onPress={() => applyZoomPercent(transcriptionScale + 10)}
          size="compact"
        />
      </div>
      <span
        className="toolbar-divider"
        aria-hidden="true"
      />
      <TooltipIconButton
        aria-label="Reset transcription zoom"
        className="zoom-action"
        tooltip="Reset transcription size to 100%"
        icon={<IconReset />}
        onPress={() => applyZoomPercent(100)}
        size="compact"
      />
    </div>
  );
}
