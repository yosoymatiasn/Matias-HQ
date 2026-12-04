import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import type { Plugin, ResolvedConfig } from 'vite';

/** Opaque-origin Sandbox frames cannot fetch ES modules without server CORS support.
 * Compile the same React entry to one classic script, preserving iframe isolation and
 * compatibility with ordinary static hosts. This is generated output, not another app.
 */
export function isolatedPreview(): Plugin {
  let config: ResolvedConfig;
  let compiled: Promise<{ code: string; css: string }> | undefined;
  async function assets() {
    compiled ??= (async () => {
      const result = await build({
        configFile: false,
        root: config.root,
        mode: 'production',
        publicDir: false,
        logLevel: 'error',
        plugins: [react()],
        oxc: { jsx: { development: false, refresh: false } },
        define: {
          'process.env.NODE_ENV': JSON.stringify('production'),
          'import.meta.env.DEV': false,
          'import.meta.env.PROD': true,
          'import.meta.env.HQ_SANDBOX': true,
        },
        build: {
          write: false,
          minify: true,
          lib: {
            entry: resolve(config.root, 'src/main.tsx'),
            name: 'HqSandbox',
            formats: ['iife'],
            fileName: () => 'sandbox-preview.js',
          },
        },
      });
      const outputs = Array.isArray(result) ? result : [result];
      for (const output of outputs) {
        if (!('output' in output)) continue;
        const entry = output.output.find((item) => item.type === 'chunk' && item.isEntry);
        if (entry?.type === 'chunk') {
          const css = output.output
            .filter((item) => item.type === 'asset' && item.fileName.endsWith('.css'))
            .map((item) => (item.type === 'asset' ? String(item.source) : ''))
            .join('\n');
          if (!css) throw new Error('Sandbox build did not produce its stylesheet.');
          return { code: entry.code, css };
        }
      }
      throw new Error('Sandbox build did not produce its entry script.');
    })();
    return compiled;
  }
  async function html(source: string, stylesheet: string) {
    const template = await readFile(resolve(config.root, 'index.html'), 'utf8');
    const entry = '<script type="module" src="/src/main.tsx"></script>';
    if (!template.includes(entry)) throw new Error('Sandbox could not find the app entry.');
    return template
      .replace(/^    <link rel="(?:manifest|icon|apple-touch-icon)"[^\n]*\n/gm, '')
      .replace(entry, `<script src="${source}"></script>`)
      .replace('</head>', `<link rel="stylesheet" href="${stylesheet}" />\n</head>`)
      .replaceAll('src="/', 'src="./')
      .replaceAll('href="/', 'href="./');
  }
  return {
    name: 'hq-isolated-preview',
    configResolved(resolved) {
      config = resolved;
    },
    configureServer(server) {
      const invalidate = (path: string) => {
        if (
          path.startsWith(resolve(config.root, 'src') + '/') ||
          path === resolve(config.root, 'index.html')
        )
          compiled = undefined;
      };
      server.watcher.on('change', invalidate);
      server.httpServer?.once('close', () => server.watcher.off('change', invalidate));
      server.middlewares.use(async (request, response, next) => {
        const path = new URL(request.url ?? '/', 'http://localhost').pathname;
        if (!['/sandbox.html', '/sandbox-preview.js', '/sandbox-preview.css'].includes(path))
          return next();
        try {
          response.setHeader('Cache-Control', 'no-store');
          response.setHeader(
            'Content-Type',
            path.endsWith('.html')
              ? 'text/html'
              : path.endsWith('.css')
                ? 'text/css'
                : 'application/javascript',
          );
          response.end(
            path.endsWith('.html')
              ? await html('./sandbox-preview.js', './sandbox-preview.css')
              : (await assets())[path.endsWith('.css') ? 'css' : 'code'],
          );
        } catch (error) {
          compiled = undefined;
          next(error);
        }
      });
    },
    async generateBundle() {
      const { code, css } = await assets();
      const name = `assets/sandbox-preview-${createHash('sha256').update(code).digest('hex').slice(0, 12)}.js`;
      this.emitFile({ type: 'asset', fileName: name, source: code });
      const cssName = `assets/sandbox-preview-${createHash('sha256').update(css).digest('hex').slice(0, 12)}.css`;
      this.emitFile({ type: 'asset', fileName: cssName, source: css });
      this.emitFile({
        type: 'asset',
        fileName: 'sandbox.html',
        source: await html('./' + name, './' + cssName),
      });
    },
  };
}
