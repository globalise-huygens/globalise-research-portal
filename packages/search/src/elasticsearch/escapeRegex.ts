/** A literal text inside a regular expression of Elasticsearch, such as the `include` of an aggregation */
export const escapeRegex = (text: string) => text.replace(/[.?+*|{}[\]()"\\#@&<>~]/g, '\\$&');
