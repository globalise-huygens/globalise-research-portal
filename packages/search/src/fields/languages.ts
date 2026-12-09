import { toWildcardTest } from '../utils/wildcards';

// The languages of the documents. The index names a language by its code of ISO 639-3 (`nld`,
// `fra`); the search shows and reads it by its English name

/**
 * The codes that the documents index has (9 December 2026), the most used first: the languages
 * that can be written by their name, as `language:French`. A code that is not here is still
 * shown by its name, and found by its code.
 */
const knownCodes = [
  'nld', 'fra', 'eng', 'lat', 'msa', 'por', 'deu', 'spa', 'dan', 'ita', 'fas', 'sin', 'lzh', 'ben', 'art', 'jpn', 'bug', 'chu',
  'grc', 'guj', 'heb', 'tam',
] as const;

const names = new Intl.DisplayNames(['en'], { type: 'language', fallback: 'none' });

// Codes that stand for no language of their own, which the runtime has no name for
const otherNames: Readonly<Record<string, string>> = { art: 'Artificial language' };

/** The English name of a language by its code: `nld` is Dutch. A code without a name is shown as it is */
export function toLanguageName(code: string): string {
  return otherNames[code] ?? safeName(code) ?? code;
}

/**
 * The code of a language that is written by its English name or by its code, whatever its
 * capitals: `French` and `FRA` are `fra`. What is neither is taken as a code: an index with a
 * language that is not known here is still searched by it.
 */
export function toLanguageCode(text: string): string {
  const wanted = normalize(text);
  return knownCodes.find((code) => code === wanted || normalize(toLanguageName(code)) === wanted) ?? wanted;
}

/**
 * The codes of the languages whose English name or code fits a wildcard pattern, whatever its
 * capitals: `Fren*` is `fra`, and `p*` is Portuguese (`por`) and Persian (`fas`).
 */
export function findLanguageCodes(pattern: string): string[] {
  const fits = toWildcardTest(pattern.trim());
  return knownCodes.filter((code) => fits(code) || fits(toLanguageName(code)));
}

/** Whether a language can be written by its name: its name leads back to its code */
export function isWrittenByName(code: string): boolean {
  return toLanguageCode(toLanguageName(code)) === code;
}

// The runtime fails for what is no code at all
function safeName(code: string): string | undefined {
  try {
    return names.of(code);
  } catch {
    return undefined;
  }
}

const normalize = (text: string) => text.trim().toLowerCase();
