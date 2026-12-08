import handler, { createServerEntry } from '@tanstack/react-start/server-entry';
import { getContentAsset } from '@globalise/content/serve';
import { provideRouterSetup } from '@globalise/router';
import { handleMcpLog, mcpLogPath } from '@globalise/search/mcpLog';
import { routerSetup } from './routerSetup.ts';

provideRouterSetup(routerSetup);

/**
 * Serve content assets, take the tool calls of the MCP server, or use default router
 */
export default createServerEntry({
  async fetch(request, opts) {
    const { pathname } = new URL(request.url);

    const asset = await getContentAsset(pathname);
    if (asset) {
      return asset;
    }

    if (pathname === mcpLogPath) {
      return handleMcpLog(request);
    }

    return handler.fetch(request, opts);
  },
});
