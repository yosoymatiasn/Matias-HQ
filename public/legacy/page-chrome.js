// Source-bound projections and commands for the React top bar and Area tabs.
function readTopBarSnapshot(host) {
  const personId = host.dataset.personId ?? '';
  const photo = profileAvatarPhoto(state.profile);
  const crop = state.profile.avatar;
  return Object.freeze({
    title: host.dataset.topBarTitle ?? '',
    date: host.dataset.topBarDate ?? '',
    dashboard: host.dataset.dashboard === 'true',
    areaPage: host.dataset.areaPage === 'true',
    ownerId: currentPortalId(),
    personId,
    personLabel: currentPerson()?.name ?? '',
    parentHref: personId ? peopleDirectoryURL : '',
    storageOK,
    avatar: photo
      ? Object.freeze({ image: photo.image, x: crop.x, y: crop.y, zoom: crop.zoom })
      : null,
  });
}
function runTopBarAction(action, source, opener) {
  if (action === 'history') openDailyHistory();
  else if (action === 'search') openHqSearch();
  else if (action === 'theme')
    saveAppearance({ ...appearance, mode: appearance.mode === 'dark' ? 'light' : 'dark' });
  else if (action === 'appearance') openAppearance(opener);
  else if (action === 'profile-avatar') editProfileAvatar(state.profile);
  else if (action === 'media-library') openMediaLibrary();
  else if (source.ownerId === currentPortalId()) {
    if (action === 'area' && state.areas.some((area) => area.id === source.ownerId)) edit('area');
    else if (action === 'person' && currentPerson()?.id === source.personId)
      edit('person', source.personId);
  }
}
function readPortalTabsSnapshot(ownerId) {
  const portal = portalById(ownerId);
  const active = activePortalTab(portal);
  if (!portal || !active || ownerId === PROFILE_ROUTE) return null;
  const relationships = ownerId === RELATIONSHIPS_ID;
  const people = relationships && isPeopleDirectoryRoute();
  const links = relationships
    ? [
        {
          id: 'overview',
          href: portalTabURL(ownerId),
          title: relationshipsOverview.title,
          current: !people && active === relationshipsOverview,
        },
        { id: 'people', href: peopleDirectoryURL, title: 'People', current: people },
      ]
    : [];
  for (const tab of portal.tabs ?? [])
    links.push({
      id: `tab:${tab.id}`,
      href: portalTabURL(ownerId, tab.id),
      title: tab.title,
      current: !people && tab === active,
      reorderId: tab.id,
    });
  return Object.freeze({
    ownerId,
    restoreId: state.restoreId,
    label: portal.name,
    people,
    canRename: !people && active !== relationshipsOverview,
    activeId: active.id,
    activeTitle: active.title,
    links: Object.freeze(links.map((link) => Object.freeze(link))),
  });
}
function runPortalTabAction(action, source) {
  if (state.restoreId !== source.restoreId) return;
  const portal = state.areas.find((area) => area.id === source.ownerId);
  if (!portal) return;
  if (action === 'add') return addPortalTab(portal);
  const tab = portal.tabs?.find((tab) => tab.id === source.activeId);
  if (action === 'remove' && tab) return removePortalTab(portal, tab);
}
function renameSourcePortalTab(source, title) {
  if (state.restoreId !== source.restoreId || !title.trim()) return false;
  const portal = state.areas.find((area) => area.id === source.ownerId);
  const tab = portal?.tabs?.find((tab) => tab.id === source.activeId);
  if (!tab) return false;
  savePortalTabTitle(tab, title.trim());
  return true;
}
