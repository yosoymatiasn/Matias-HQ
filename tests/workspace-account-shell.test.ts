import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const swTemplate = readFileSync(
  new URL('../tools/workspace-account-sw.js', import.meta.url),
  'utf8',
);
const origin = 'https://hq.example';
const build = {
  id: 'sample-build',
  assets: ['/theme-init.js', '/assets/app-v1.js', '/assets/app-v1.css'],
};
const source = swTemplate.replace("'__HQ_ACCOUNT_SHELL_BUILD__'", JSON.stringify(build));
const shell = '<meta name="hq-account-shell" content="sample-build"><main>HQ Account</main>';

function harness() {
  const cacheName = 'hq-account-shell-' + build.id;
  const buffers = new Map<string, Map<string, Response>>([
    ['hq-account-shell-old', new Map()],
    ['other-app', new Map()],
  ]);
  const handlers = new Map<string, (event: object) => void>();
  const calls: { path: string; credentials?: string }[] = [];
  let online = true;
  let currentShell = shell;
  let claims = 0;
  let retirements = 0;

  runInNewContext(source, {
    URL,
    self: {
      addEventListener: (name: string, listener: (event: object) => void) =>
        handlers.set(name, listener),
      location: { origin },
      registration: { unregister: async () => ++retirements },
      clients: { claim: async () => ++claims },
    },
    caches: {
      keys: async () => [...buffers.keys()],
      delete: async (name: string) => buffers.delete(name),
      match: async (
        request: { url: string; origin?: boolean } | string,
        options: { cacheName: string; ignoreVary?: boolean },
      ) => {
        if (typeof request !== 'string' && request.origin && !options.ignoreVary) return;
        const path = typeof request === 'string' ? request : new URL(request.url).pathname;
        return buffers.get(options.cacheName)?.get(path)?.clone();
      },
      open: async (name: string) => {
        const cache = buffers.get(name) ?? new Map();
        buffers.set(name, cache);
        return { put: async (path: string, response: Response) => cache.set(path, response) };
      },
    },
    fetch: async (request: { url: string } | string, init?: { credentials?: string }) => {
      const path = typeof request === 'string' ? request : new URL(request.url).pathname;
      calls.push({ path, credentials: init?.credentials });
      if (!online) throw new Error('Offline');
      if (!build.assets.includes(path))
        return new Response(currentShell, { headers: { 'Content-Type': 'text/html' } });
      return new Response('asset ' + path, { headers: { 'Content-Type': 'text/plain' } });
    },
  });
  return {
    cacheName,
    buffers,
    calls,
    claims: () => claims,
    retirements: () => retirements,
    offline: () => {
      online = false;
    },
    replaceShell: (html: string) => {
      currentShell = html;
    },
    lifecycle(name: 'install' | 'activate') {
      let result: Promise<unknown> | undefined;
      handlers.get(name)!({ waitUntil: (promise: Promise<unknown>) => (result = promise) });
      return result!;
    },
    fetch(path: string, { method = 'GET', mode = 'navigate', requestHasOrigin = false } = {}) {
      let result: Promise<Response> | undefined;
      handlers.get('fetch')!({
        request: {
          url: new URL(path, origin).href,
          method,
          mode,
          ...(requestHasOrigin ? { origin: true } : {}),
        },
        respondWith: (promise: Promise<Response>) => (result = promise),
      });
      return result;
    },
  };
}

test('offline account shell retains only named public assets and bypasses private requests', async () => {
  const app = harness();
  await app.lifecycle('install');
  await app.lifecycle('activate');
  assert.equal(app.claims(), 1);
  assert.equal(app.buffers.has('hq-account-shell-old'), false);
  assert.equal(app.buffers.has('other-app'), true);
  assert.deepEqual(
    [...app.buffers.get(app.cacheName)!.keys()].sort(),
    ['/index.html', ...build.assets].sort(),
  );
  assert.ok(app.calls.every((call) => call.credentials === 'omit'));
  app.offline();

  const navigation = await app.fetch('/areas/reset');
  assert.equal(await navigation?.text(), shell);
  const css = await app.fetch('/assets/app-v1.css', { mode: 'cors', requestHasOrigin: true });
  assert.equal(await css?.text(), 'asset /assets/app-v1.css');
  for (const url of [
    '/api/workspace-account',
    '/api/workspace-media',
    '/unknown',
    '/?sandbox-preview=1',
    'https://outside.example/assets/app-v1.js',
  ])
    assert.equal(app.fetch(url), undefined);
  assert.equal(app.fetch('/areas/reset', { method: 'POST' }), undefined);
});

test('the account worker prefers online updates and retires when a different product deploys', async () => {
  const app = harness();
  await app.lifecycle('install');
  await app.lifecycle('activate');

  const updatedShell = shell.replace('sample-build', 'updated-build');
  app.replaceShell(updatedShell);
  const updated = await app.fetch('/people');
  assert.equal(await updated?.text(), updatedShell);
  assert.equal(app.retirements(), 0);

  app.replaceShell('<html><main>Local-only HQ</main></html>');
  const replaced = await app.fetch('/');
  assert.equal(await replaced?.text(), '<html><main>Local-only HQ</main></html>');
  assert.equal(app.retirements(), 1);
  assert.equal(app.buffers.has(app.cacheName), false);
  assert.equal(app.buffers.has('other-app'), true);
  assert.equal(app.fetch('/people'), undefined);
});

test('a build swap during precaching leaves the previous working cache in place', async () => {
  const app = harness();
  app.replaceShell(shell.replace('sample-build', 'different-build'));
  await assert.rejects(app.lifecycle('install'), /changed builds/);
  assert.equal(app.buffers.has('hq-account-shell-old'), true);
  assert.equal(app.buffers.has(app.cacheName), false);
});
