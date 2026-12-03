import { cacheActionRowProjection } from './action-row.js';
import { dialog, state, uid } from './app.js';
import {
  areaOrganizer,
  moveAreaOrganizerItem,
  moveOrganizerEntry,
  renderAreaOrganizer,
} from './area-organizer.js';
/** @type {typeof import('../compat/runtime-contracts').readAreaOrganizer} */
export function readAreaOrganizer() {
  if (!areaOrganizer) return null;
  const { sections, openMove, token, error } = areaOrganizer;
  return cacheActionRowProjection(new Map(), 'view', {
    token,
    error,
    openMove: openMove
      ? {
          ...openMove,
        }
      : null,
    sections: sections.map((section) => ({
      id: section.id,
      name: section.name ?? '',
      areas: section.areas.map(({ id, name, icon }) => ({
        id,
        name,
        icon,
      })),
    })),
  });
}
/** @type {typeof import('../compat/runtime-contracts').adoptAreaOrganizerList} */
export function adoptAreaOrganizerList(host) {
  if (areaOrganizer) areaOrganizer.list = host.querySelector('.area-organizer-list');
}
/** @type {typeof import('../compat/runtime-contracts').invalidateAreaOrganizerView} */
export function invalidateAreaOrganizerView() {
  if (areaOrganizer) areaOrganizer.token = undefined;
}
export function showAreaOrganizerError(message) {
  areaOrganizer.error = message;
  if (window.hqBridge?.refreshAreaOrganizer()) return;
  const error = document.querySelector('.area-organizer-error');
  error.textContent = message;
  error.hidden = false;
}
/** @type {typeof import('../compat/runtime-contracts').runAreaOrganizerAction} */
export function runAreaOrganizerAction(token, action, id, value) {
  if (
    !areaOrganizer ||
    areaOrganizer.token !== token ||
    !dialog.open ||
    areaOrganizer.restoreId !== state.restoreId
  )
    return;
  const { sections, openMove } = areaOrganizer;
  if (action === 'rename') {
    if (typeof value !== 'string') return;
    const group = sections.find((section) => section.id === id && id);
    if (group) {
      group.name = value;
      window.hqBridge?.refreshAreaOrganizer();
    }
    return;
  }
  if (action === 'toggle-area' || action === 'toggle-group') {
    const kind = action === 'toggle-area' ? 'area' : 'group';
    if (
      kind === 'group'
        ? !sections.some((s) => s.id === id && id)
        : !sections.some((s) => s.areas.some((a) => a.id === id))
    )
      return;
    const focus = {
      kind,
      id,
    };
    areaOrganizer.openMove = openMove?.kind === kind && openMove.id === id ? null : focus;
    renderAreaOrganizer(focus);
    return;
  }
  if (action === 'destination') {
    const from = sections.find((section) => section.areas.some((area) => area.id === id));
    if (from && sections.some((section) => section.id === value))
      moveAreaOrganizerItem(id, value, from.id, 'append');
    return;
  }
  if (action === 'add') {
    const group = {
      id: uid(),
      name: '',
      areas: [],
    };
    sections.splice(-1, 0, group);
    areaOrganizer.openMove = null;
    renderAreaOrganizer(
      {
        kind: 'group',
        id: group.id,
      },
      true,
    );
    return;
  }
  if (!openMove) return;
  if (action === 'remove' && openMove.kind === 'group') {
    const index = sections.findIndex((section) => section.id === openMove.id && section.id);
    if (index < 0) return;
    const [removed] = sections.splice(index, 1);
    sections.at(-1).areas.push(...removed.areas);
    areaOrganizer.openMove = null;
    renderAreaOrganizer();
    document.querySelector('[data-organizer-add]').focus();
    return;
  }
  if (action === 'up' || action === 'down') {
    const section = sections.find((section) =>
      section.areas.some((area) => area.id === openMove.id),
    );
    const entries = openMove.kind === 'group' ? sections : section?.areas;
    if (!entries) return;
    const index = entries.findIndex((item) => item.id === openMove.id),
      to = index + (action === 'up' ? -1 : 1);
    if (
      index < 0 ||
      to < 0 ||
      to >= entries.length ||
      (openMove.kind === 'group' && !entries[to].id)
    )
      return;
    moveOrganizerEntry(entries, entries[index], entries[to], action === 'up' ? 'before' : 'after');
    renderAreaOrganizer();
  }
}
let initialized = false;
export function initializeAreaOrganizerViewModule() {
  if (initialized) return;
  initialized = true;
}
