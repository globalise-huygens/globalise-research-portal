import type { PageMeta } from '@globalise/content';

export function isResearchGuide(page: PageMeta): boolean {
  return page.path.startsWith('pages/explore/research-guides/')
    && page.type !== 'guide-index'
    && page.status !== 'planned';
}
