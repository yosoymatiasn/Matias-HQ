import { fileURLToPath } from 'node:url';
import { isolatedPreview } from './tools/isolated-preview.ts';
import { runtimeTestBindings } from './tools/runtime-test-bindings.ts';
import { localWorkspaceAccount } from './tools/local-workspace-account.ts';
import { workspaceAccountShell } from './tools/workspace-account-shell.ts';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  // Path routes can load the entry document from a nested URL.
  base: loadEnv(mode, process.cwd(), 'VITE_').VITE_HQ_HASH_ROUTING === 'true' ? './' : '/',
  plugins: [
    react(),
    isolatedPreview(),
    workspaceAccountShell(),
    ...(mode === 'test' ? [runtimeTestBindings()] : []),
    ...(process.env.HQ_LOCAL_ACCOUNT_SERVER === '1' ? [localWorkspaceAccount()] : []),
  ],
  resolve: {
    alias:
      loadEnv(mode, process.cwd(), 'VITE_').VITE_HQ_BETA === 'true'
        ? [
            {
              find: '../features/music/focus-tracks/urls',
              replacement: fileURLToPath(
                new URL('./src/features/music/focus-tracks/beta-urls.ts', import.meta.url),
              ),
            },
          ]
        : [],
  },
  server: { host: '127.0.0.1', port: 4173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  build: {
    outDir: 'dist',
    rolldownOptions: {
      output: {
        // Cache React independently of app edits; keep feature UI separate from services.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules/, priority: 20 },
            { name: 'ui', test: /src\/(features\/(?!media\/)|components\/)/, priority: 10 },
          ],
        },
      },
    },
  },
}));
