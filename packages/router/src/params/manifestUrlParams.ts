import { asString } from './urlParams.ts';
import { type SearchUrlParams, validateSearchUrlParams } from './searchUrlParams.ts';

/** A text that the viewer can open with, next to the scan: the English translation */
export const viewerTexts = ['translation'] as const;
export type ViewerText = (typeof viewerTexts)[number];

export type ManifestUrlParams = SearchUrlParams & {
  snippet?: string;
  annotation?: string;
  'hit-index'?: number;
  // The text that the viewer opens with, instead of the one it showed last
  view?: ViewerText;
};

export function validateManifestUrlParams(params: Record<string, unknown>): ManifestUrlParams {
  return {
    ...validateSearchUrlParams(params),
    snippet: asString(params.snippet),
    annotation: asString(params.annotation),
    'hit-index': asIndex(params['hit-index']),
    view: viewerTexts.find((text) => text === params.view),
  };
}

function asIndex(value: unknown): number | undefined {
  const index = Number(asString(value));
  return Number.isInteger(index) && index >= 0 ? index : undefined;
}
