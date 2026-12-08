export type PageMetadata = {
  title: string;
  description?: string;
  type?: 'website' | 'article';
  structuredData?: Record<string, unknown>;
  image?: {
    src: string;
    alt: string;
    width?: number;
    height?: number;
    type?: string;
  };
};

export function pageMetadataHead({ title, description, type = 'website', image, structuredData }: PageMetadata, origin: string) {
  const imageUrl = image ? toImageUrl(image.src, origin) : undefined;
  return {
    scripts: structuredData ? [{
      type: 'application/ld+json',
      children: JSON.stringify({
        ...structuredData,
        ...(typeof structuredData.image === 'string' ? { image: toImageUrl(structuredData.image, origin) } : {}),
        ...(structuredData['@type'] === 'WebSite' ? { url: new URL('/', origin).href } : {}),
      }).replace(/</g, '\\u003c'),
    }] : [],
    meta: [
      { title },
      { property: 'og:site_name', content: 'Globalise' },
      { property: 'og:type', content: type },
      { property: 'og:title', content: title },
      { name: 'twitter:card', content: imageUrl ? 'summary_large_image' : 'summary' },
      { name: 'twitter:title', content: title },
      ...(image && imageUrl ? [
        { property: 'og:image', content: imageUrl },
        { property: 'og:image:alt', content: image.alt },
        ...(image.width ? [{ property: 'og:image:width', content: String(image.width) }] : []),
        ...(image.height ? [{ property: 'og:image:height', content: String(image.height) }] : []),
        ...(image.type ? [{ property: 'og:image:type', content: image.type }] : []),
        { name: 'twitter:image', content: imageUrl },
        { name: 'twitter:image:alt', content: image.alt },
      ] : []),
      ...(description ? [
        { name: 'description', content: description },
        { property: 'og:description', content: description },
        { name: 'twitter:description', content: description },
      ] : []),
    ],
  };
}

function toImageUrl(src: string, origin: string): string | undefined {
  try {
    const url = new URL(src, origin);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}
