import { navigateRoute } from '../app/navigation';
import { cacheActionRowProjection } from './action-row.js';
import { confirmHqAction } from './browser-feedback.js';
import { dialog, makeArea, onEdit, save, state } from './app.js';
import { uid } from '../domain/id';
import { render } from './page-render.js';
import {
  areaRosterHref,
  areaTabHref,
  ensureAreaSlugs,
  retireAreaSlug,
} from '../domain/area-routes';
import { isPeopleDirectoryStore, peopleDirectoryURL } from '../domain/people-routes';
import {
  ensurePeopleStore,
  personAreaIds,
  RELATIONSHIPS_ID,
  relationshipsArea,
  clearPeopleAreaMemberships,
} from './people.js';
import { basePortalCards, portalEditor } from './portal-cards.js';
import { addPortalTab, portalCardTabs } from './portal-tabs.js';
function areaNameKey(name) {
  return name.trim().replace(/\s+/g, ' ').normalize('NFC').toLowerCase();
}

function editableArea(id) {
  return state.areas.find((area) => area.id === id && !isPeopleDirectoryStore(area));
}

// Area content and card/tab identities remain in the existing workspace.
export function commitAreaEditor(id, draft) {
  const area = id ? editableArea(id) : undefined;
  if (id && !area) return { ok: false };

  const name = draft.name.trim();
  if (!name) return { ok: false, nameError: 'Enter an Area name.' };
  const nameKey = areaNameKey(name);
  if (
    (!area || areaNameKey(area.name) !== nameKey) &&
    state.areas.some(
      (candidate) => !isPeopleDirectoryStore(candidate) && areaNameKey(candidate.name) === nameKey,
    )
  ) {
    return { ok: false, nameError: 'An Area already has this name. Choose a different name.' };
  }

  const description = draft.description.trim(),
    icon = draft.icon.trim() || '○';
  if (area) {
    Object.assign(area, {
      name,
      description,
      icon,
    });
  } else {
    const item = makeArea(uid(), name, icon, description);
    item.cards = basePortalCards(item);
    const group = state.areaGroups.find((group) => group.id === draft.groupId);
    if (group) {
      item.groupId = group.id;
      group.collapsed = false;
    }
    state.areas.push(item);
    ensureAreaSlugs(state);
    navigateRoute(areaTabHref(item));
  }
  return { ok: true };
}
export function openPeopleDirectory() {
  navigateRoute(peopleDirectoryURL);
}
export function canAddPeopleTab(area) {
  return Boolean(area && area.id !== RELATIONSHIPS_ID && area.peopleTab !== true);
}
export function addPeopleTab(id) {
  const area = state.areas.find((candidate) => candidate.id === id);
  if (!canAddPeopleTab(area)) return;
  area.peopleTab = true;
  save();
  dialog.close();
  navigateRoute(areaRosterHref(area));
}
export function commitAreaTab(id, value) {
  const title = value.trim(),
    current = editableArea(id);
  if (!title || !current) return false;
  const tab = {
    id: uid(),
    title,
  };
  if (!portalCardTabs(current).length) for (const card of current.cards) card.tabId = tab.id;
  current.tabs = [...(current.tabs ?? []), tab];
  navigateRoute(areaTabHref(current, tab.id));
  return true;
}
export async function removeAreaEditor(id, valid = () => true) {
  const restoreId = state.restoreId,
    submit = onEdit,
    opening = editableArea(id);
  if (!valid() || !opening) return false;

  const sharesPeople = relationshipsArea()?.people?.some(
    (person) => id === RELATIONSHIPS_ID || personAreaIds(person).includes(id),
  );
  const message = sharesPeople
    ? 'Delete this area and its cards? Profiles stay in People.'
    : 'Delete this area and all of its content?';
  if (!(await confirmHqAction(message, 'Delete'))) return false;

  const area = editableArea(id);
  if (!valid() || !dialog.open || restoreId !== state.restoreId || onEdit !== submit || !area)
    return false;

  retireAreaSlug(state, area);
  state.areas = state.areas.filter((candidate) => candidate.id !== id);
  if (id === RELATIONSHIPS_ID && area.people?.length) ensurePeopleStore().people = area.people;
  clearPeopleAreaMemberships(id);
  save();
  dialog.close();
  navigateRoute('#home');
  render();
  return true;
}
/** @type {typeof import('../compat/runtime-contracts').createAreaEditorSession} */
export function createAreaEditorSession(request, renderer) {
  const { kind, id } = request;
  const area = id ? editableArea(id) : undefined;
  if ((id && !area) || (kind === 'tab' && !area)) return;
  const restoreId = state.restoreId;
  const opening = cacheActionRowProjection(new Map(), 'opening', {
    kind,
    editing: Boolean(area),
    initial: {
      name: area?.name ?? '',
      description: area?.description ?? '',
      icon: area?.icon === '○' ? '' : (area?.icon ?? ''),
      groupId: '',
    },
    groups: state.areaGroups.map(({ id, name }) => ({
      id,
      name: name.trim() || 'New group',
    })),
    addTab: Boolean(area && !portalCardTabs(area).length),
    addPeopleTab: kind === 'tab' && canAddPeopleTab(area),
  });
  let submit;
  const replacing = dialog.open;
  const fields = portalEditor(
    kind === 'tab' ? 'Add tab' : area ? 'Portal details' : 'New life area',
    '',
    () => submit?.() ?? false,
    kind === 'tab' ? 'Add tab' : area ? 'Save changes' : 'Create area',
  );
  let active = true,
    removing = false;
  const valid = () =>
    active && dialog.open && restoreId === state.restoreId && (!id || Boolean(editableArea(id)));
  const session = {
    opening,
    commit(draft) {
      if (!valid() || removing) return { ok: false };
      const result =
        kind === 'tab' ? { ok: commitAreaTab(id, draft.name) } : commitAreaEditor(id, draft);
      if (result.ok) active = false;
      return result;
    },
    async remove() {
      if (!valid() || !id || kind !== 'area' || removing) return false;
      removing = true;
      try {
        return await removeAreaEditor(id, valid);
      } finally {
        removing = false;
      }
    },
    addTab() {
      if (valid() && id && opening.addTab) addPortalTab(state.areas.find((area) => area.id === id));
    },
    addPeopleTab() {
      if (valid() && id && opening.addPeopleTab && !removing) {
        active = false;
        addPeopleTab(id);
      }
    },
    close() {
      if (active) {
        active = false;
        dialog.close();
      }
    },
    invalidate() {
      active = false;
    },
  };
  submit = renderer.mount(
    {
      fields,
      secondary: document.querySelector('#edit-secondary-action'),
    },
    session,
  );
  if (replacing || !area || kind === 'tab') fields.querySelector('input')?.focus();
  return session;
}
