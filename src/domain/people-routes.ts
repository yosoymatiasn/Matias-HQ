export const RELATIONSHIPS_ID = 'relationships';

export function areaPeopleURL(areaId: string) {
  return '#' + encodeURIComponent(areaId) + '/people';
}

export function areaNavigationHref(area: { id: string; peopleHome?: boolean }) {
  return area.id === RELATIONSHIPS_ID && area.peopleHome === true
    ? areaPeopleURL(area.id)
    : '#' + encodeURIComponent(area.id);
}
