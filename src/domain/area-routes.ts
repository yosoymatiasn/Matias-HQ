import type { AreaV1, WorkspaceV1 } from '../persistence/workspace-v1';
import { isPeopleDirectoryStore } from './people-routes';

const areaRoutePrefix = '#/areas/';
const slugPattern = /^[\p{Letter}\p{Number}]+(?:-[\p{Letter}\p{Number}]+)*$/u;

function isAreaSlug(value: unknown): value is string {
  return typeof value === 'string' && slugPattern.test(value);
}

function baseAreaSlug(name: string) {
  const words = name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{Mark}+/gu, '')
    .replace(/[^\p{Letter}\p{Number}]+/gu, '-')
    .replace(/^-|-$/g, '');
  return Array.from(words).slice(0, 64).join('').replace(/-$/, '') || 'area';
}

export function ensureAreaSlugs(data: WorkspaceV1) {
  const used = new Set(
    Array.isArray(data.retiredAreaRouteSlugs) ? data.retiredAreaRouteSlugs.filter(isAreaSlug) : [],
  );
  const missing: AreaV1[] = [];
  for (const area of data.areas) {
    if (isPeopleDirectoryStore(area)) continue;
    if (!isAreaSlug(area.routeSlug) || used.has(area.routeSlug)) missing.push(area);
    else used.add(area.routeSlug);
  }
  for (const area of missing) {
    const base = baseAreaSlug(area.name);
    let slug = base;
    for (let suffix = 2; used.has(slug); suffix++) slug = base + '-' + suffix;
    area.routeSlug = slug;
    used.add(slug);
  }
  return missing.length > 0;
}

export function retireAreaSlug(data: WorkspaceV1, area: AreaV1) {
  if (!isAreaSlug(area.routeSlug)) return;
  const slugs = Array.isArray(data.retiredAreaRouteSlugs) ? data.retiredAreaRouteSlugs : [];
  if (!slugs.includes(area.routeSlug)) data.retiredAreaRouteSlugs = [...slugs, area.routeSlug];
}

export function areaNavigationHref(area: Pick<AreaV1, 'id' | 'routeSlug'>, suffix = '') {
  const slug = area.routeSlug;
  return (
    (isAreaSlug(slug)
      ? areaRoutePrefix + encodeURIComponent(slug)
      : '#' + encodeURIComponent(area.id)) + suffix
  );
}

export function areaTabHref(area: Pick<AreaV1, 'id' | 'routeSlug'>, tabId?: string) {
  return areaNavigationHref(area, tabId ? '/tab/' + encodeURIComponent(tabId) : '');
}

export function areaRosterHref(area: Pick<AreaV1, 'id' | 'routeSlug'>) {
  return areaNavigationHref(area, '/people');
}

export function readAreaRoute(hash: string, areas: readonly AreaV1[]) {
  const match = /^(#\/areas\/|#)([^/]+)(\/people|\/tab\/[^/]+)?$/.exec(hash);
  if (!match) return;
  const [, prefix, key, suffix = ''] = match;
  const canonical = prefix === areaRoutePrefix;
  try {
    const identity = decodeURIComponent(key);
    const area = areas.find(
      (candidate) => (canonical ? candidate.routeSlug : candidate.id) === identity,
    );
    if (area && !isPeopleDirectoryStore(area)) return { area, suffix };
  } catch {
    // Malformed bookmarks fall through to regular navigation.
  }
}
