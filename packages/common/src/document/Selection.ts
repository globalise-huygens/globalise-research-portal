import { Id } from '../annotation';
import { CanvasSource } from './ManifestViewerSlice';

export type Selection =
  | { type: 'word'; id: Id; block?: Id }
  | { type: 'classified'; id: Id; words: Id[]; block?: Id }
  | { type: 'block'; id: Id };

/**
 * When clicking a highlight, that highlight should also be shown in other views,
 * however the original view that was clicked into, should not scroll.
 * To allow differentiating between views, the source of a click is stored.
 */
export type ClickedSelection = Selection & {
  source: CanvasSource
};
