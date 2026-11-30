import { asString } from './urlParams.ts';

export type ObjectCardUrlParams = {
  voyage?: string;
};

export function validateObjectCardUrlParams(params: Record<string, unknown>): ObjectCardUrlParams {
  return { voyage: asString(params.voyage) };
}
