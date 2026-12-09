import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';
import { accountSecurityHeaders } from './workspace-account-headers.ts';

const publicAssets = [
  '/theme-init.js',
  '/app.webmanifest',
  '/icons/hq-180.png',
  '/icons/hq-192.png',
  '/icons/hq-512.png',
];

export function workspaceAccountShell(): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'hq-workspace-account-shell',
    apply: 'build',
    configResolved(resolved) {
      config = resolved;
    },
    generateBundle: {
      order: 'post',
      async handler(_options, bundle) {
        if (config.env.VITE_HQ_ACCOUNT_SYNC !== 'true' || config.env.VITE_HQ_BETA === 'true')
          return;

        const shell = bundle['index.html'];
        if (
          shell?.type !== 'asset' ||
          typeof shell.source !== 'string' ||
          !shell.source.includes('</head>')
        )
          throw new Error('HQ account build did not produce an app shell.');

        const bundledAssets = Object.keys(bundle)
          .filter(
            (path) =>
              path.startsWith(config.build.assetsDir + '/') &&
              !path.startsWith(config.build.assetsDir + '/sandbox-preview-') &&
              /\.(?:js|css)$/.test(path),
          )
          .sort()
          .map((path) => '/' + path);
        const assets = [...publicAssets, ...bundledAssets];
        const template = await readFile(
          resolve(config.root, 'tools/workspace-account-sw.js'),
          'utf8',
        );
        const publicSources = await Promise.all(
          publicAssets.map((path) => readFile(resolve(config.publicDir, path.slice(1)))),
        );
        const hash = createHash('sha256')
          .update(shell.source)
          .update(JSON.stringify(assets))
          .update(JSON.stringify(accountSecurityHeaders))
          .update(template);
        for (const source of publicSources) hash.update(source);
        const id = hash.digest('hex').slice(0, 24);

        shell.source = shell.source.replace(
          '</head>',
          '  <meta name="hq-account-shell" content="' + id + '" />\n</head>',
        );
        this.emitFile({
          type: 'asset',
          fileName: '_headers',
          source:
            '/*\n' +
            Object.entries(accountSecurityHeaders)
              .map(([name, value]) => '  ' + name + ': ' + value)
              .join('\n') +
            '\n',
        });
        this.emitFile({
          type: 'asset',
          fileName: 'hq-account-sw.js',
          source: template.replace("'__HQ_ACCOUNT_SHELL_BUILD__'", JSON.stringify({ id, assets })),
        });
      },
    },
  };
}
