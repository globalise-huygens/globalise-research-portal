import type { PageMeta } from '@globalise/content';

export function isResearchGuide(page: PageMeta): boolean {
  const isGuide = page.path.startsWith('pages/explore/research-guides/')
    && page.type !== 'guide-index';
  const isLegacyGuide = (
    page.path.startsWith('pages/explore/themes/') && page.type === 'theme'
  ) || (
    page.path.startsWith('pages/explore/collections/')
      && page.type === 'collection'
  );
  return (isGuide || isLegacyGuide)
    && page.status !== 'planned';
}

export function homeResearchGuides(pages: PageMeta[]): PageMeta[] {
  const guides = pages.filter(isResearchGuide);
  const featured = guides.filter((guide) => guide.featured);
  const others = guides.filter((guide) => !guide.featured);
  const remainingSlots = Math.max(0, 4 - featured.length);
  const selected = [...featured, ...others.slice(0, remainingSlots)];
  const imageIndex = selected.findIndex((guide) => guide.hero);
  if (imageIndex > 0) {
    selected.unshift(...selected.splice(imageIndex, 1));
  }
  return selected;
}
