import { useLocation, type NavigateOptions } from '@tanstack/react-router';
import { Outlet, useRouter } from '@globalise/router';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-aria-components';
import { Toasts } from '@globalise/design';
import { SiteFooter } from './SiteFooter.tsx';
import { SiteNavbar } from './SiteNavbar.tsx';
import { useErrorToasts } from './useErrorToasts.ts';
import './index.css';

export function RootLayout() {
  const router = useRouter();
  useErrorToasts(router.options.context.queryClient);
  const showFooter = useLocation({
    select: ({ pathname }) =>
      pathname === '/' ||
      pathname === '/content' ||
      pathname.startsWith('/content/'),
  });

  return (
    <QueryClientProvider client={router.options.context.queryClient}>
      <RouterProvider navigate={(href, options) => void router.navigate({ href, ...options })}>
        <div className='site-shell'>
          <SiteNavbar/>
          <Toasts/>
          <div className='site-content'>
            <Outlet/>
            {showFooter && <SiteFooter/>}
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
