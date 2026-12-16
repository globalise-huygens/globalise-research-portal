import { pageMetadataHead, type PageMetadata } from './pageMetadata.ts';
import { orThrow } from '@globalise/common';
import { QueryClient } from '@tanstack/react-query';
import {
  type AnyRoute,
  createRouter,
  type ErrorRouteComponent,
  type NotFoundRouteComponent,
  type RouteById,
  type RouteComponent,
  type RouteIds,
} from '@tanstack/react-router';
import { parseUrlParams, stringifyUrlParams } from './params/urlParams.ts';
import { routeTree } from './routeTree.gen.ts';

export type RouterContext = {
  queryClient: QueryClient;
};

export type AppRouter = ReturnType<typeof createAppRouter>;

export type RouteId = RouteIds<AppRouter['routeTree']>;

export type RouteComponents = Record<RouteId, RouteComponent>;

export type RouteLoaders = Partial<Record<RouteId, RouteLoader>>;

type RouteLoader = (match: {
  params: Record<string, string>;
}) => Promise<unknown>;

export type RouterSetup = {
  components: RouteComponents;
  loaders: RouteLoaders;
  stylesheets?: Partial<Record<RouteId, string[]>>;
  fallbacks: FallbackComponents;
  homeMetadata?: PageMetadata;
  shareImage?: PageMetadata['image'];
  pageMetadata?: { [Id in RouteId]?: RouteMetadata<Id> };
};

type RouteMetadata<Id extends RouteId> =
  | PageMetadata
  | ToPageMetadata<Id>;

type ToPageMetadata<Id extends RouteId> = (
  loaderData: unknown,
  params: RouteParams<Id>,
) => PageMetadata;

type RouteParams<Id extends RouteId> =
  RouteById<AppRouter['routeTree'], Id>['types']['allParams'];

type FallbackComponents = {
  notFound: NotFoundRouteComponent;
  error: ErrorRouteComponent;
};

export function getRouter(): AppRouter {
  const {
    components, loaders, fallbacks, homeMetadata,
    pageMetadata, shareImage, stylesheets,
  } =
    routerSetup ??
    orThrow('Provide the router setup before creating the router');
  const router = createAppRouter(fallbacks);
  for (const id of Object.keys(components) as RouteId[]) {
    const route: AnyRoute = router.routesById[id];
    route.options.loader = loaders[id];
    route.update({
      component: components[id],
      head: createRouteHead({
        routeHead: route.options.head,
        metadata: pageMetadata?.[id] ?? (id === '/' ? homeMetadata : undefined),
        stylesheets: stylesheets?.[id] ?? [],
        shareImage,
        router,
      }),
    });
  }
  return router;
}

function createRouteHead({ routeHead, metadata, stylesheets, shareImage, router }: {
  routeHead: AnyRoute['options']['head'];
  metadata: NonNullable<RouterSetup['pageMetadata']>[RouteId];
  stylesheets: string[];
  shareImage: RouterSetup['shareImage'];
  router: AppRouter;
}): AnyRoute['options']['head'] {
  if (!metadata && !stylesheets.length) {
    return routeHead;
  }
  return async (context) => {
    const existing = await routeHead?.(context);
    const { loaderData, params } = context;
    const page = typeof metadata === 'function'
      ? metadata(loaderData, params)
      : metadata;
    return {
      ...existing,
      ...(page && pageMetadataHead({ ...page, image: page.image ?? shareImage }, router.origin)),
      links: [
        ...(existing?.links ?? []),
        ...stylesheets.map((href) => ({ rel: 'stylesheet', href })),
      ],
    };
  };
}

export function provideRouterSetup(setup: RouterSetup) {
  routerSetup = setup;
}

let routerSetup: RouterSetup | undefined;

function createAppRouter(fallbacks: FallbackComponents) {
  return createRouter({
    routeTree,
    context: { queryClient: new QueryClient() } satisfies RouterContext,
    pathParamsAllowedCharacters: [':'],
    parseSearch: parseUrlParams,
    stringifySearch: stringifyUrlParams,
    scrollToTopSelectors: [
      '.site-content:has(> :is(.blog-index, .blog-post, .content-page, .content-home))',
    ],
    defaultNotFoundComponent: fallbacks.notFound,
    defaultErrorComponent: fallbacks.error,
  });
}

declare module '@tanstack/react-router' {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  interface Register {
    router: AppRouter;
  }
}
