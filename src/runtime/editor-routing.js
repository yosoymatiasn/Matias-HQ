import { currentRoute } from '../app/navigation';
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
import { editPerson, currentPerson, isPeopleDirectoryRoute, personURL } from './people.js';
import { peopleDirectoryURL } from '../domain/people-routes';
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
import { current, currentPortalId, state, dismissSidebarDrawer } from './app.js';
import { esc } from './html.js';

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
  if (type === 'new-person') {
    const roster = currentRoute() !== peopleDirectoryURL && isPeopleDirectoryRoute();
    return editPerson(undefined, roster ? currentPortalId() : undefined);
  }
  if (type === 'person') return editPerson(id);
  if (type === 'nyc') return editNyc(id, cardId);
  if (type === 'nyc-category' || type === 'new-nyc-category') return editNycCategory(id, opener);
  if (type === 'today-task') return chooseTodayTask();
  const currentView = current();
  const source = pin && dashboardPinSource(pin);
  if (pin && !source) return;
  const portalId =
    source?.areaId ??
    (!currentView && currentRoute() !== NYC_ROUTE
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
      `<label>Name<input name="name" value="${esc(area?.name)}" required maxlength="250" aria-describedby="area-name-error"></label>
      <p class="area-name-error" id="area-name-error" role="alert"></p>` +
      (area
        ? details
        : groupPicker +
          `<details class="area-create-options"><summary>More options</summary>${details}</details>`);
    const options = area
      ? '<button type="button" class="text-button nyc-delete" data-delete-area>Delete this area</button>'
      : '';
    const editor = portalEditor(
      area ? 'Portal details' : 'New life area',
      fields + options,
      (form) => {
        const result = commitAreaEditor(area?.id, {
          name: form.name.value,
          description: form.description.value,
          icon: form.icon.value,
          groupId: form.areaGroup?.value,
        });
        if (result.nameError) {
          nameError.textContent = result.nameError;
          name.setAttribute('aria-invalid', 'true');
          name.focus();
        }
        return result.ok;
      },
      area ? 'Save changes' : 'Create area',
      {
        secondaryAction:
          area && !portalCardTabs(area).length
            ? '<button type="button" class="text-button" data-edit="new-tab">Add tab…</button>'
            : '',
      },
    );
    const nameError = editor.querySelector('#area-name-error');
    const name = editor.querySelector('[name="name"]');
    name?.addEventListener('input', () => {
      nameError.textContent = '';
      name.removeAttribute('aria-invalid');
    });
    if (!area) name?.focus();
    editor
      .querySelector('[data-delete-area]')
      ?.addEventListener('click', () => void removeAreaEditor(area.id));
    return;
  }
  if (type === 'link' && card) return editPortalLink(portalId, card.id, id);
}
