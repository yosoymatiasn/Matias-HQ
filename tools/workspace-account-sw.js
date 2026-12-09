const build = '__HQ_ACCOUNT_SHELL_BUILD__';
const cachePrefix = 'hq-account-shell-';
const cacheName = cachePrefix + build.id;
const shellPath = '/index.html';
const shellMarker = '<meta name="hq-account-shell" content="';
const appRoutes =
  /^\/(?:index\.html|areas\/[^/]+(?:\/people|\/tab\/[^/]+)?|people(?:\/[^/]+)?|people-directory|help(?:\/[^/]+)?|daily\/[^/]+|relationships\/people|pinboard|around-town|profile)?\/?$/;
const assetPaths = new Set(build.assets);
let retired = false;

async function loadPublicAsset(path) {
  const response = await fetch(path, {
    cache: 'reload',
    credentials: 'omit',
    redirect: 'error',
  });
  if (!response.ok) throw new Error('HQ could not cache ' + path);
  return response;
}

async function precache() {
  const shell = await loadPublicAsset(shellPath);
  if (!(await shell.clone().text()).includes(shellMarker + build.id + '"'))
    throw new Error('HQ changed builds while preparing to go offline.');
  const assets = await Promise.all(
    build.assets.map(async (path) => {
      const response = await loadPublicAsset(path);
      // A static host may return the SPA fallback for files from a replaced deploy.
      if (response.headers.get('Content-Type')?.includes('text/html'))
        throw new Error('HQ could not cache ' + path);
      return [path, response];
    }),
  );
  const cache = await caches.open(cacheName);
  await Promise.all(
    [...assets, [shellPath, shell]].map(([path, response]) => cache.put(path, response)),
  );
}

async function clearShellCaches(keep) {
  const names = await caches.keys();
  await Promise.all(
    names
      .filter((name) => name.startsWith(cachePrefix) && name !== keep)
      .map((name) => caches.delete(name)),
  );
}

async function retire() {
  retired = true;
  await self.registration.unregister();
  await clearShellCaches();
}

async function navigate(request) {
  let response;
  try {
    response = await fetch(request);
  } catch (error) {
    const cached = await caches.match(shellPath, { cacheName });
    if (cached) return cached;
    throw error;
  }
  if (
    response.ok &&
    response.headers.get('Content-Type')?.includes('text/html') &&
    (!response.redirected || new URL(response.url).origin === self.location.origin)
  ) {
    const html = await response
      .clone()
      .text()
      .catch(() => undefined);
    if (html !== undefined && !html.includes(shellMarker)) await retire().catch(() => {});
  }
  return response;
}

self.addEventListener('install', (event) => event.waitUntil(precache()));
self.addEventListener('activate', (event) => {
  event.waitUntil(clearShellCaches(cacheName).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (retired || request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (
    request.mode === 'navigate' &&
    appRoutes.test(url.pathname) &&
    !url.searchParams.has('sandbox-preview')
  ) {
    event.respondWith(navigate(request));
  } else if (!url.search && assetPaths.has(url.pathname)) {
    // Public assets are precached by URL without credentials. Module and stylesheet
    // requests may send Origin while precaching does not, even on the same host.
    event.respondWith(
      caches
        .match(url.pathname, { cacheName, ignoreVary: true })
        .then((asset) => asset ?? fetch(request)),
    );
  }
});
