import { useLocation, type NavigateOptions } from '@tanstack/react-router';
import { Outlet, useRouter } from '@globalise/router';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-aria-components';
import { Toasts } from '@globalise/design';
import { SiteFooter } from './SiteFooter.tsx';
import { SiteNavbar } from './SiteNavbar.tsx';
import { useErrorToasts } from './useErrorToasts.ts';
import './index.css';
import './ObjectCardPage.css';
import { handle } from '@globalise/common/uri';

export function RootLayout() {
  const router = useRouter();
  useErrorToasts(router.options.context.queryClient);
  const pathname = useLocation({
    select: ({ pathname }) => pathname,
  });
  const isHome = pathname === '/';
  const isViewer = pathname.startsWith(`/${handle}/inventory:`);

  return (
    <QueryClientProvider client={router.options.context.queryClient}>
      <RouterProvider navigate={(href, options) => void router.navigate({ href, ...options })}>
        <div className='site-shell'>
          <SiteNavbar/>
          <Toasts/>
          <div className='site-content'>
            <Outlet/>
            {!isViewer && <SiteFooter compact={!isHome}/>}
          </div>
        </div>
      </RouterProvider>
    </QueryClientProvider>
  );
}

declare module 'react-aria-components' {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  interface RouterConfig {
    routerOptions: Pick<NavigateOptions, 'resetScroll'>;
  }
}
