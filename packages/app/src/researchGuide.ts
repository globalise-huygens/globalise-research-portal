import type { PageMeta } from '@globalise/content';

export function isResearchGuide(page: PageMeta): boolean {
  return page.path.startsWith('pages/explore/research-guides/')
    && page.type !== 'guide-index'
    && page.status !== 'planned';
}

export function homeResearchGuides(pages: PageMeta[]): PageMeta[] {
  const guides = pages.filter(isResearchGuide);
  const featured = guides.filter((guide) => guide.featured);
  const others = guides.filter((guide) => !guide.featured);
  return [...featured, ...others.slice(0, Math.max(0, 4 - featured.length))];
}
