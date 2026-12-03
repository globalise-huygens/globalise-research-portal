/**
 * Serialize using JSON.stringify, implemented natively,
 * making it much faster than seroval, the default of Tanstack.
 */
export function toJsonResponse<T extends Json>(json: JsonString<T>): JsonResponse<T> {
  return new Response(json, { headers: { 'content-type': 'application/json' } });
}

export function stringifyTyped<T extends Json>(value: T): JsonString<T> {
  return JSON.stringify(value) as JsonString<T>;
}

/**
 * JSON.serialize typeset, stricter than tanstack with seroval, i.e. not including undefined, map, date, etc
 */
export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

export type JsonResponse<T extends Json> = Omit<Response, 'json'> & { json(): Promise<T> };

declare const jsonType: unique symbol;

export type JsonString<T extends Json> = string & { [jsonType]: T };
