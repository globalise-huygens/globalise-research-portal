import { describe, expect, it } from 'vitest';
import { pageMetadataHead } from './pageMetadata';

const image = {
  src: '/og/globalise.png', alt: 'Globalise archive preview', width: 1200, height: 630, type: 'image/png',
};

describe('share image metadata', () => {
  it('resolves a local image against the serving origin for social crawlers', () => {
    const { meta } = pageMetadataHead({ title: 'Globalise', image }, 'https://portal.example.org');
    expect(meta).toEqual(expect.arrayContaining([
      { property: 'og:image', content: 'https://portal.example.org/og/globalise.png' },
      { property: 'og:image:alt', content: image.alt },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { property: 'og:image:type', content: 'image/png' },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:image', content: 'https://portal.example.org/og/globalise.png' },
      { name: 'twitter:image:alt', content: image.alt },
    ]));
  });

  it('preserves an external editorial image URL without inventing dimensions', () => {
    const { meta } = pageMetadataHead({
      title: 'Article', image: { src: 'https://images.example.org/hero.jpg', alt: 'A manuscript' },
    }, 'http://localhost:5174');
    expect(meta).toContainEqual({ property: 'og:image', content: 'https://images.example.org/hero.jpg' });
    expect(meta.some((tag) => 'property' in tag && tag.property === 'og:image:width')).toBe(false);
  });

  it('omits unsupported image URL protocols', () => {
    const { meta } = pageMetadataHead({ title: 'Globalise', image: { ...image, src: 'data:image/png;base64,abc' } }, 'https://example.org');
    expect(meta).toContainEqual({ name: 'twitter:card', content: 'summary' });
    expect(meta.some((tag) => 'property' in tag && tag.property === 'og:image')).toBe(false);
  });
});
