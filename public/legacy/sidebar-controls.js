// Temporary navigation boundary. No content, media or editable workspace objects cross it.
let sidebarSnapshotKey;
let sidebarSnapshot;
function readSidebarSnapshot(activeHref) {
  const sections = sidebarAreaSections()
    .filter((section) => section.areas.length)
    .map((section) => ({
      id: section.id,
      label: section.name ?? '',
      collapsed: Boolean(section.collapsed),
      links: section.areas.map((area) => ({
        id: area.id,
        href: `#${encodeURIComponent(area.id)}`,
        icon: area.icon,
        label: area.name,
      })),
    }));
  const next = { activeHref, pinned: state.preferences.sidebar.pinned, sections };
  const key = JSON.stringify(next);
  if (key === sidebarSnapshotKey) return sidebarSnapshot;
  sidebarSnapshotKey = key;
  sidebarSnapshot = Object.freeze({
    ...next,
    sections: Object.freeze(
      sections.map((section) =>
        Object.freeze({
          ...section,
          links: Object.freeze(section.links.map((link) => Object.freeze(link))),
        }),
      ),
    ),
  });
  return sidebarSnapshot;
}
function toggleSidebarGroup(id) {
  const group = state.areaGroups.find((item) => item.id === id);
  if (!group) return;
  group.collapsed = !group.collapsed;
  const nav = document.querySelector('#nav');
  if (!nav.closest('[data-react-sidebar]')) syncSidebarAreaGroups(nav);
  save();
}
function toggleSidebarPin() {
  const preferences = state.preferences.sidebar;
  preferences.pinned = !preferences.pinned;
  persistSidebar();
}
function openSidebarEditor(kind) {
  if (kind === 'groups') editAreaOrganizer();
  else if (kind === 'area') edit('new-area');
}
function importSidebarBackup(input) {
  return importHqBackup({ currentTarget: input });
}
function restoreLegacySidebar() {
  sidebarMarkup = '';
  renderSidebar(
    portalById(currentPortalId()),
    location.hash === NYC_ROUTE,
    location.hash === SANDBOX_ROUTE,
  );
  updateSidebar();
}
