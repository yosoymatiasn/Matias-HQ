import { Readable } from 'node:stream';
import type { Plugin, Connect } from 'vite';
import workspaceAccount, { workspaceAccountPath } from '../netlify/functions/workspace-account.ts';
import { accountSecurityHeaders } from './workspace-account-headers.ts';

/** Run the real production handler on Vite’s loopback server for an isolated account test. */
export function localWorkspaceAccount(): Plugin {
  const upstream = new URL(process.env.HQ_SUPABASE_URL ?? 'http://127.0.0.1');
  if (upstream.protocol !== 'http:' || upstream.hostname !== '127.0.0.1')
    throw new Error('The local HQ account server requires loopback Supabase.');
  const middleware: Connect.NextHandleFunction = (request, response, next) => {
    const { host } = request.headers;
    if (!host || !request.url) return next();
    const url = new URL(request.url, 'http://' + host);
    if (url.pathname !== workspaceAccountPath) return next();

    void (async () => {
      const headers = new Headers();
      for (let index = 0; index < request.rawHeaders.length; index += 2)
        headers.append(request.rawHeaders[index], request.rawHeaders[index + 1]);
      const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
      const init: RequestInit & { duplex: 'half' } = {
        headers,
        method: request.method,
        body: hasBody ? (Readable.toWeb(request) as ReadableStream<Uint8Array>) : undefined,
        duplex: 'half',
      };
      const result = await workspaceAccount(new Request(url, init));
      response.statusCode = result.status;
      result.headers.forEach((value, name) => {
        if (name !== 'set-cookie') response.setHeader(name, value);
      });
      const cookies = result.headers.getSetCookie();
      if (cookies.length) response.setHeader('Set-Cookie', cookies);
      response.end(Buffer.from(await result.arrayBuffer()));
    })().catch(() => {
      response.statusCode = 502;
      response.end();
    });
  };
  return {
    name: 'hq-local-workspace-account',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
      if (
        server.config.env.VITE_HQ_ACCOUNT_SYNC === 'true' &&
        server.config.env.VITE_HQ_BETA !== 'true'
      ) {
        server.middlewares.use((_request, response, next) => {
          for (const [name, value] of Object.entries(accountSecurityHeaders))
            response.setHeader(name, value);
          next();
        });
      }
    },
  };
}
