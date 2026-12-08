/** Describe editorial page types, without inventing identities or publication dates. */
export function contentStructuredData(meta: { title: string; [key: string]: unknown }): Record<string, unknown> {
  const fields = meta;
  const type = fields.type === 'archived-post'
    ? 'BlogPosting'
    : ['guide', 'tutorial', 'theme'].includes(String(fields.type)) ? 'Article' : 'WebPage';
  const description = typeof fields.summary === 'string' ? fields.summary : undefined;
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': type,
    name: meta.title,
    ...(description ? { description } : {}),
  };
  if (type !== 'WebPage') {
    data.headline = meta.title;
    const hero = fields.hero;
    if (hero && typeof hero === 'object' && 'src' in hero && typeof hero.src === 'string') {
      data.image = hero.src;
    }
  }
  // Blog pages display these bylines and dates; other pages do not always do so.
  if (type === 'BlogPosting') {
    if (Array.isArray(fields.authors)) {
      const authors = fields.authors.filter((name): name is string => typeof name === 'string' && !!name.trim());
      if (authors.length) {
        data.author = authors.map((name) => ({ '@type': 'Person', name }));
      }
    }
    const original = fields.originalPublication;
    const originalDate = original && typeof original === 'object' && 'date' in original ? original.date : undefined;
    const date = fields.datePublished ?? originalDate;
    if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      data.datePublished = date;
    }
  }
  return data;
}
