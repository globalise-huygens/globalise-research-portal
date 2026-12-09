/** What the parts of a wildcard pattern become when it is rewritten */
type Rewriting = {
  // For a `*`: any letters
  any: string;
  // For a `?`: one letter
  one: string;
  // For the text between them, as it is meant: a sign after a `\` is that sign
  text: (text: string) => string;
};

/**
 * A wildcard pattern, as the query language has it (`b*n`, `?anda`, `a\*b`), rewritten part by
 * part: into a regular expression of Elasticsearch or of the browser. A `\` at the end has no sign
 * after it and is left out.
 */
export function rewriteWildcards(pattern: string, { any, one, text }: Rewriting): string {
  return pattern.replace(/\\(.?)|[*?]|[^*?\\]+/gs, (part: string, escaped?: string) => {
    if (part === '*') {
      return any;
    }
    return part === '?' ? one : text(escaped ?? part);
  });
}

// A literal text inside a regular expression of the browser, which also runs this
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Whether a text fits a wildcard pattern as a whole, whatever its capitals */
export function toWildcardTest(pattern: string): (text: string) => boolean {
  const regex = new RegExp(`^${rewriteWildcards(pattern, { any: '.*', one: '.', text: escapeRegExp })}$`, 'is');
  return (text) => regex.test(text);
}
