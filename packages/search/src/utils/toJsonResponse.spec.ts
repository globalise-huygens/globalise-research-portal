import { describe, expect, it } from 'vitest';
import { toJsonResponse, stringifyTyped } from './toJsonResponse.ts';

describe(toJsonResponse.name, () => {
  it('responds with the value as json', async () => {
    const value = { foo: ['bar', 0, true, null] };
    const response = toJsonResponse(stringifyTyped(value));
    expect(response.headers.get('content-type')).toBe('application/json');
    expect(await response.json()).toEqual(value);
  });

  it('refuses values that json would lose', () => {
    const map = new Map([['foo', 0]]);
    // @ts-expect-error a Map is no json
    const json = stringifyTyped({ foo: map });
    expect(JSON.parse(json)).toEqual({ foo: {} });
  });
});
