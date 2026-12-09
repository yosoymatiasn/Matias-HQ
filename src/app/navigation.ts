// Existing route identifiers are also used in saved references and card ownership.
const aroundTownPath = '/around-town';
const aroundTownRoute = '#around-nyc';

const appRoutes =
  /^\/(?:areas\/[^/]+(?:\/people|\/tab\/[^/]+)?|people(?:\/[^/]+)?|people-directory|help(?:\/[^/]+)?|daily\/[^/]+|relationships\/people|pinboard|around-town|profile|sandbox)$/;

function usesHashRoutes() {
  return (
    import.meta.env.HQ_SANDBOX === true ||
    import.meta.env.VITE_HQ_HASH_ROUTING === 'true' ||
    location.hostname?.endsWith('.chatgpt.site')
  );
}

export function appEntryPath() {
  return usesHashRoutes() ? location.pathname : '/';
}

function routeFromPath(pathname: string) {
  if (pathname === '/' || pathname === '/index.html') return '#home';
  if (pathname === aroundTownPath) return aroundTownRoute;
  if (pathname.startsWith('/people/')) return '#relationships/person/' + pathname.slice(8);
  return pathname.startsWith('/areas/') || ['/people', '/people-directory'].includes(pathname)
    ? '#' + pathname
    : '#' + pathname.slice(1);
}

export function currentRoute() {
  const hash = location.hash;
  if (hash === '#' + aroundTownPath) return aroundTownRoute;
  if (usesHashRoutes() || (hash && hash !== '#main')) return hash;
  return routeFromPath(location.pathname.replace(/\/$/, '') || '/');
}

export function routeHref(route: string) {
  if (route === aroundTownRoute) return usesHashRoutes() ? '#' + aroundTownPath : aroundTownPath;
  if (usesHashRoutes() || !route.startsWith('#') || route === '#main') return route;
  if (route === '#home') return '/';
  // These bare IDs can refer to imported Areas. The central directory uses #/people.
  if (route === '#people' || route === '#people-directory') return route;
  const pathname = route.startsWith('#relationships/person/')
    ? '/people/' + route.slice('#relationships/person/'.length)
    : '/' + route.slice(1).replace(/^\//, '');
  return appRoutes.test(pathname) ? pathname : route;
}

let lastRoute: string;

function historyHref(path: string) {
  return path.startsWith('/') ? path + location.search : path;
}

export function replaceRoute(route: string) {
  const href = routeHref(route);
  if (href.startsWith('/') && href === location.pathname && !location.hash) return;
  if (href === location.hash) return;
  window.history.replaceState(window.history.state, '', historyHref(href));
  lastRoute = currentRoute();
}

export function navigateRoute(route: string) {
  const href = routeHref(route);
  if (!href.startsWith('/')) {
    location.hash = href;
    return;
  }
  if (href === location.pathname && !location.hash) return;
  window.history.pushState(null, '', historyHref(href));
  setTimeout(() => window.dispatchEvent(new Event('hq-navigation')), 0);
}

export function listenToNavigation(onChange: (previous: string, current: string) => void) {
  lastRoute = currentRoute();
  if (!usesHashRoutes()) {
    for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')) {
      const href = link.getAttribute('href')!;
      const path = routeHref(href);
      if (path !== href) link.setAttribute('href', path);
    }
  }
  function changed() {
    const current = currentRoute();
    const previous = lastRoute;
    lastRoute = current;
    if (previous !== current) onChange(previous, current);
    else if (!usesHashRoutes() && location.hash !== '#main') replaceRoute(current);
  }
  window.addEventListener('hashchange', changed);
  window.addEventListener('popstate', changed);
  window.addEventListener('hq-navigation', changed);
  document.addEventListener('click', (event) => {
    if (
      usesHashRoutes() ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      !(event.target instanceof Element)
    )
      return;
    const link = event.target.closest('a[href]');
    if (!(link instanceof HTMLAnchorElement) || link.target || link.hasAttribute('download'))
      return;
    const href = link.getAttribute('href')!;
    const pathname = href.startsWith('#') ? routeHref(href) : href;
    if (pathname !== '/' && !appRoutes.test(pathname)) return;
    event.preventDefault();
    navigateRoute(routeFromPath(pathname));
  });
}
