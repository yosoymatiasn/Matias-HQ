import { personSearchText } from '../domain/person-details';
import { toast } from './browser-feedback.js';
import { comparisonRenderers } from '../compat/rendering-mode';
import { cacheActionRowProjection } from './action-row.js';
import { save, state } from './app.js';
import {
  editPerson,
  peopleDirectoryContents,
  peopleDirectoryProjection,
  personAreaIds,
  personAreaLinks,
  personById,
  personMetadata,
  personMetadataContents,
  setPersonAreaIds,
} from './people.js';
/** @type {typeof import('../compat/runtime-contracts').peopleViewSnapshots} */
export let peopleViewSnapshots;
/** @type {typeof import('../compat/runtime-contracts').peopleViewTarget} */
export function peopleViewTarget(host) {
  return Object.freeze({
    kind: host.dataset.peopleView,
    areaId: host.dataset.areaId,
    personId: host.dataset.personId,
    restoreId: state.restoreId,
  });
}
/** @type {typeof import('../compat/runtime-contracts').readPeopleView} */
export function readPeopleView(target) {
  if (target.restoreId !== state.restoreId) return null;
  let projection;
  if (target.kind === 'directory') {
    projection = peopleDirectoryProjection(target.areaId);
    if (!projection) return null;
  } else if (target.kind === 'profile') {
    const person = personById(target.personId);
    if (!person) return null;
    projection = {
      kind: 'profile',
      details: personMetadata(person),
      areas: personAreaLinks(person),
    };
  } else return null;
  return cacheActionRowProjection(peopleViewSnapshots, JSON.stringify(target), projection);
}
/** @type {typeof import('../compat/runtime-contracts').addPersonFromDirectory} */
export function addPersonFromDirectory(target) {
  if (target.kind === 'directory' && readPeopleView(target)) editPerson(undefined, target.areaId);
}
/** @type {import('../state/contracts').HqBridge['removePersonFromDirectory']} */
export function removePersonFromDirectory(target, personId) {
  if (target.kind !== 'directory' || !target.areaId) return false;
  const area = readPeopleView(target)?.area;
  if (!area) return false;
  const person = personById(personId);
  if (!person) return false;
  const areas = personAreaIds(person);
  if (!areas.includes(target.areaId)) return false;
  setPersonAreaIds(
    person,
    areas.filter((id) => id !== target.areaId),
  );
  save();
  toast('Removed from ' + area.name + '.', () => {
    const current = personById(personId);
    if (!current || !readPeopleView(target)?.area) {
      toast();
      return;
    }
    setPersonAreaIds(current, [...personAreaIds(current), area.id]);
    save();
    const host = document.querySelector(
      '[data-people-view="directory"]:not([data-react-people-view])',
    );
    if (host?.dataset.areaId === area.id) restorePeopleView(host, target);
    toast('Added back to ' + area.name + '.');
  });
  return true;
}
/** @type {typeof import('../compat/runtime-contracts').restorePeopleView} */
export function restorePeopleView(host, target) {
  if (!comparisonRenderers) return;
  const data = readPeopleView(target);
  host.innerHTML = !data
    ? ''
    : data.kind === 'directory'
      ? peopleDirectoryContents(data)
      : personMetadataContents(data.details, data.areas);
}
function filterNativeRoster(host) {
  const term = personSearchText(host.querySelector('[data-people-query]')?.value ?? '');
  for (const row of host.querySelectorAll('[data-people-entry]')) {
    row.hidden = !row.dataset.peopleEntry.includes(term);
  }
  for (const group of host.querySelectorAll('[data-people-group]')) {
    group.hidden = !group.querySelector('[data-people-entry]:not([hidden])');
  }
  const empty = host.querySelector('[data-people-empty]');
  if (empty)
    empty.hidden = Boolean(
      host.querySelector('[data-people-panel]:not([hidden]) [data-people-entry]:not([hidden])'),
    );
}
let initialized = false;
export function initializePeopleViewModule() {
  if (initialized) return;
  initialized = true;
  peopleViewSnapshots = new Map();
  if (!comparisonRenderers) return;
  const nativeDirectory = (element) =>
    element?.closest?.('[data-people-view="directory"]:not([data-react-people-view])');
  document.addEventListener('input', (event) => {
    const host = nativeDirectory(event.target);
    if (host && event.target.matches?.('[data-people-query]')) filterNativeRoster(host);
  });
  document.addEventListener('click', (event) => {
    const button = event.target?.closest?.('button[data-people-mode], button[data-people-remove]');
    const host = nativeDirectory(button);
    if (!host) return;
    const { peopleMode, peopleRemove } = button.dataset;
    if (peopleMode) {
      for (const option of host.querySelectorAll('button[data-people-mode]')) {
        option.setAttribute('aria-pressed', String(option === button));
      }
      for (const panel of host.querySelectorAll('[data-people-panel]')) {
        panel.hidden = panel.dataset.peoplePanel !== peopleMode;
      }
      filterNativeRoster(host);
    } else {
      const target = peopleViewTarget(host);
      if (removePersonFromDirectory(target, peopleRemove)) {
        restorePeopleView(host, target);
        host.querySelector('[data-edit="new-person"]')?.focus();
      }
    }
  });
}
