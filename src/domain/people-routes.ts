export const RELATIONSHIPS_ID = 'relationships';

export function areaPeopleURL(areaId: string) {
  return '#' + encodeURIComponent(areaId) + '/people';
}

// The leading slash keeps the directory separate from every saved Area ID.
export const peopleDirectoryURL = '#/people-directory';

export function isPeopleDirectoryStore(area?: {
  id: string;
  peopleHome?: boolean;
  cards?: readonly unknown[];
  tabs?: readonly unknown[];
  notes?: string;
  description?: string;
  links?: readonly unknown[];
  tasks?: readonly unknown[];
  routine?: readonly unknown[];
}) {
  return (
    area?.id === RELATIONSHIPS_ID &&
    area.peopleHome === true &&
    !area.cards?.length &&
    !area.tabs?.length &&
    !area.notes &&
    !area.description &&
    !area.links?.length &&
    !area.tasks?.length &&
    !area.routine?.length
  );
}

export function areaNavigationHref(area: { id: string }) {
  return '#' + encodeURIComponent(area.id);
}
