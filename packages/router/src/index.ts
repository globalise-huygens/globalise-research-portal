export {
  provideRouterSetup,
  type RouteComponents,
  type RouteId,
  type RouteLoaders,
  type RouterSetup,
} from './router.ts';
export { toContentHref } from './href/toContentHref.ts';
export { toHref } from './href/toHref.ts';
export {
  defaultInventory,
  toCanvasHref,
  toDocumentHref,
  toManifestHref,
  toViewerHref,
} from './href/viewerHref.ts';
export {
  type SearchUrlParams,
  validateFacets,
  validateSearchUrlParams,
} from './params/searchUrlParams.ts';
export {
  type ManifestUrlParams,
  validateManifestUrlParams,
} from './params/manifestUrlParams.ts';
export { type Facet, facets } from './params/facetDefinitions.ts';
export {
  getRouteApi,
  lazyRouteComponent,
  Outlet,
  useLocation,
  useNavigate,
  useRouter,
  useSearch,
} from '@tanstack/react-router';

export type { PageMetadata } from './pageMetadata.ts';
export { toPageTitle, usePageTitle } from './pageTitle.ts';
export { getViewerPageTitle } from './viewerPageTitle.ts';
