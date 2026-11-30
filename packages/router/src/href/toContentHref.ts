import type { RouteId } from '../router.ts';
import type { ContentUrlParams } from '../params/contentUrlParams.ts';
import { stringifyUrlParams } from '../params/urlParams.ts';

export function toContentHref(
  slug: string,
  search: ContentUrlParams = {},
): string {
  const path = contentPagePath.replace('$slug', encodeURIComponent(slug));
  return `${path}${stringifyUrlParams(search)}`;
}

const contentPagePath = '/content/$slug' satisfies RouteId;
