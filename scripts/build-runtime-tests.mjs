import { build } from 'vite';
import { runtimeTestBindings } from '../tools/runtime-test-bindings.ts';
await build({
  configFile: false,
  mode: 'test',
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
