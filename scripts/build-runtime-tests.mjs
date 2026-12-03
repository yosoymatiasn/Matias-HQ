import { build } from 'vite';
import { runtimeTestBindings } from '../tools/runtime-test-bindings.ts';
await build({
  configFile: false,
  publicDir: false,
  logLevel: 'warn',
  plugins: [runtimeTestBindings()],
  build: {
    outDir: '.build',
    emptyOutDir: false,
    minify: false,
    lib: {
      entry: 'tests/runtime-entry.ts',
      name: 'HqTestRuntime',
      formats: ['iife'],
      fileName: () => 'runtime-tests.js',
    },
  },
});
