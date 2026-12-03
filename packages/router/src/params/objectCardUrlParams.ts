import { asString } from './urlParams.ts';

export type ObjectCardUrlParams = {
  focused?: string;
};

export function validateObjectCardUrlParams(params: Record<string, unknown>): ObjectCardUrlParams {
  return { focused: asString(params.focused) };
}
