import { comparisonRenderers } from '../compat/rendering-mode';
import { cacheActionRowProjection } from './action-row.js';
import { state } from './app.js';
import {
  editPerson,
  peopleDirectoryContents,
  peopleDirectoryEntries,
  peopleDirectoryUpcoming,
  personById,
  personMetadata,
  personMetadataContents,
  relationshipsArea,
} from './people.js';
/** @type {typeof import('../compat/runtime-contracts').peopleViewSnapshots} */
export let peopleViewSnapshots;
/** @type {typeof import('../compat/runtime-contracts').peopleViewTarget} */
export function peopleViewTarget(host) {
  return Object.freeze({
    kind: host.dataset.peopleView,
    personId: host.dataset.personId,
    restoreId: state.restoreId,
  });
}
/** @type {typeof import('../compat/runtime-contracts').readPeopleView} */
export function readPeopleView(target) {
  if (target.restoreId !== state.restoreId) return null;
  const area = relationshipsArea();
  if (!area) return null;
  let projection;
  if (target.kind === 'directory') {
    projection = {
      kind: 'directory',
      people: peopleDirectoryEntries(area),
      upcoming: peopleDirectoryUpcoming(),
    };
  } else if (target.kind === 'profile') {
    const person = personById(target.personId);
    if (!person) return null;
    projection = {
      kind: 'profile',
      details: personMetadata(person),
    };
  } else return null;
  return cacheActionRowProjection(peopleViewSnapshots, JSON.stringify(target), projection);
}
/** @type {typeof import('../compat/runtime-contracts').addPersonFromDirectory} */
export function addPersonFromDirectory(target) {
  if (target.kind === 'directory' && readPeopleView(target)) editPerson();
}
/** @type {typeof import('../compat/runtime-contracts').restorePeopleView} */
export function restorePeopleView(host, target) {
  if (!comparisonRenderers) return;
  const data = readPeopleView(target);
  host.innerHTML = !data
    ? ''
    : data.kind === 'directory'
      ? peopleDirectoryContents(data.people, data.upcoming)
      : personMetadataContents(data.details);
}
let initialized = false;
export function initializePeopleViewModule() {
  if (initialized) return;
  initialized = true;
  peopleViewSnapshots = new Map();
}
