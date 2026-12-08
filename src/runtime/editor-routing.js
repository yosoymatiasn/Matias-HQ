import { editAreaOrganizer, areaGroupOptions } from './area-organizer.js';
import { editDashboardRoutine, dashboardPinSource } from './dashboard.js';
import { editUpcomingSettings } from './upcoming.js';
import {
  DASHBOARD_PORTAL_ID,
  portalById,
  editPortalCard,
  galleryCardSource,
  optionalField,
  portalEditor,
} from './portal-cards.js';
import {
  editPerson,
  currentPerson,
  isPeopleDirectoryRoute,
  personURL,
  relationshipsArea,
} from './people.js';
import { editNyc, editNycCategory, NYC_ROUTE } from './nyc.js';
import { chooseTodayTask } from './today-plan.js';
import { editProfileAvatar, viewGalleryPhoto, editProfileItem } from './profile.js';
import { openMediaLibrary } from './media.js';
import {
  addPortalTab,
  activePortalTab,
  renamePortalTab,
  removePeopleTab,
  removePortalTab,
  portalCardTabs,
} from './portal-tabs.js';
import { comparisonRenderers } from '../compat/rendering-mode';
import { commitAreaEditor, openPeopleDirectory, removeAreaEditor } from './area-editor.js';
import { editPortalLink } from './link-editor.js';
import { esc, current, currentPortalId, state, dismissSidebarDrawer } from './app.js';

export function field(label, name, value = '', textarea = false) {
  return `<label>${label}${textarea ? `<textarea name="${name}">${esc(value)}</textarea>` : `<input name="${name}" value="${esc(value)}" required maxlength="250">`}</label>`;
}
export function edit(type, id, cardId, pin, opener) {
  if (type === 'area-groups') return editAreaOrganizer();
  if (type === 'new-people-directory') {
    dismissSidebarDrawer();
    return openPeopleDirectory();
  }
  if (type === 'dashboard-routine') return editDashboardRoutine(id, cardId, opener);
  if (type === 'dashboard-upcoming') return editUpcomingSettings(DASHBOARD_PORTAL_ID, opener);
  if (type === 'new-person' || type === 'person') return editPerson(id);
  if (type === 'nyc') return editNyc(id, cardId);
  if (type === 'nyc-category' || type === 'new-nyc-category') return editNycCategory(id, opener);
  if (type === 'today-task') return chooseTodayTask();
  const currentView = current();
  const source = pin && dashboardPinSource(pin);
  if (pin && !source) return;
  const portalId =
    source?.areaId ??
    (!currentView && location.hash !== NYC_ROUTE
      ? DASHBOARD_PORTAL_ID
      : currentPerson()
        ? personURL(currentView.id)
        : currentPortalId());
  const portal = source?.area ?? currentView ?? portalById(portalId);
  const card = portal?.cards.find((item) => item.id === cardId);
  if (type === 'profile-avatar') return editProfileAvatar(state.profile);
  if (type === 'media-library') return openMediaLibrary();
  if (type === 'new-card' && portal) return editPortalCard(portal, undefined, portalId);
  if (type === 'card-settings' && card) return editPortalCard(portal, card, portalId, pin, opener);
  if (type === 'new-tab' && state.areas.includes(portal)) return addPortalTab(portal);
  if (type === 'rename-tab' || type === 'remove-tab') {
    if (isPeopleDirectoryRoute(portal))
      return type === 'remove-tab' ? removePeopleTab(portal) : undefined;
    const tab = activePortalTab(portal);
    if (portal?.tabs?.includes(tab))
      return type === 'rename-tab' ? renamePortalTab(tab) : removePortalTab(portal, tab);
    return;
  }
  if ((type === 'profile-item' || type === 'view-gallery-photo') && card?.type === 'photos') {
    const gallery = galleryCardSource(portalId, card);
    if (!gallery) return;
    const item = gallery.card.items.find((item) => item.id === id);
    if (id && !item) return;
    if (type === 'view-gallery-photo') return viewGalleryPhoto(gallery.card, item, gallery.ownerId);
    return editProfileItem(gallery.ownerId, gallery.card, item, card);
  }
  if (type === 'area' || type === 'new-area') {
    if (type === 'new-area') dismissSidebarDrawer();
    const area = type === 'area' ? portal : null;
    if (
      window.hqBridge?.tryAreaEditor({
        kind: 'area',
        id: area?.id,
      })
    )
      return;
    if (!comparisonRenderers) return;
    const details =
      optionalField('Description', 'description', area?.description) +
      optionalField('Symbol', 'icon', area?.icon === '○' ? '' : (area?.icon ?? ''));
    const groupPicker =
      !area && state.areaGroups.length
        ? `<label>Group<select class="area-group-picker" name="areaGroup">${areaGroupOptions(state.areaGroups)}</select></label>`
        : '';
    const fields =
      field('Name', 'name', area?.name) +
      (area
        ? details
        : groupPicker +
          `<details class="area-create-options"><summary>More options</summary>${details}</details>`);
    const options = area
      ? '<button type="button" class="text-button nyc-delete" data-delete-area>Delete this area</button>'
      : relationshipsArea()
        ? ''
        : `<div class="portal-detail-options"><label><input type="checkbox" name="includePeople">
          <span>Include a People directory</span></label></div>`;
    const editor = portalEditor(
      area ? 'Portal details' : 'New life area',
      fields + options,
      (form) =>
        commitAreaEditor(area?.id, {
          name: form.name.value,
          description: form.description.value,
          icon: form.icon.value,
          includePeople: form.includePeople?.checked,
          groupId: form.areaGroup?.value,
        }),
      area ? 'Save changes' : 'Create area',
      {
        secondaryAction:
          area && !portalCardTabs(area).length
            ? '<button type="button" class="text-button" data-edit="new-tab">Add tab…</button>'
            : '',
      },
    );
    if (!area) editor.querySelector('[name="name"]')?.focus();
    editor
      .querySelector('[data-delete-area]')
      ?.addEventListener('click', () => void removeAreaEditor(area.id));
    return;
  }
  if (type === 'link' && card) return editPortalLink(portalId, card.id, id);
}
