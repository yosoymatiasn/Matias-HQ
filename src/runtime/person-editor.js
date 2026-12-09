import { navigateRoute } from '../app/navigation';
import { cacheActionRowProjection } from './action-row.js';
import { confirmHqAction, toast } from './browser-feedback.js';
import { dialog, onEdit, save, state } from './app.js';
import { uid } from '../domain/id';
import { render } from './page-render.js';
import { personDetailsSummary, personTextDetailLimits } from '../domain/person-details';
import {
  areaHasPeopleTab,
  birthdayMonths,
  ensurePeopleStore,
  makePersonCards,
  peopleAreaOptions,
  peopleDirectoryURL,
  personAreaIds,
  personById,
  personMetadata,
  personURL,
  relationshipsArea,
  setPersonAreaIds,
  validBirthday,
} from './people.js';
import { portalEditor } from './portal-cards.js';

function personEditorRoster(areaId) {
  const area = state.areas.find(({ id }) => id === areaId);
  if (!areaHasPeopleTab(area)) return null;
  return { id: area.id, name: area.name };
}

export function readPersonEditorOpening(id, areaId) {
  const person = id ? personById(id) : undefined;
  const roster = areaId ? personEditorRoster(areaId) : null;
  if ((id && !person) || (areaId && !roster)) return;
  const birthday = person?.birthday;
  const enabledDetails = person ? personMetadata(person).map(({ key }) => key) : [];
  const areas = peopleAreaOptions();
  const names = new Map(areas.map(({ id, name }) => [id, name]));
  return cacheActionRowProjection(new Map(), 'opening', {
    editing: Boolean(person),
    summary: personDetailsSummary(enabledDetails.length),
    enabledDetails,
    months: [...birthdayMonths],
    areas,
    roster,
    people:
      roster && !person
        ? [...(relationshipsArea()?.people ?? [])]
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((entry) => {
              const memberships = personAreaIds(entry);
              return {
                id: entry.id,
                name: entry.name,
                areaNames: memberships.map((id) => names.get(id)),
                inRoster: memberships.includes(roster.id),
              };
            })
        : [],
    initial: {
      name: person?.name ?? '',
      basedIn: typeof person?.basedIn === 'string' ? person.basedIn : '',
      connection: typeof person?.connection === 'string' ? person.connection : '',
      month: String(birthday?.month ?? ''),
      day: String(birthday?.day ?? ''),
      year: String(birthday?.year ?? ''),
      areaIds: person ? personAreaIds(person) : roster ? [roster.id] : [],
    },
  });
}

function mergePersonMemberships(person, selected, initial) {
  if (!initial) return selected;
  const before = new Set(initial);
  const after = new Set(selected);
  // Apply the editor's adds and removals to the latest membership list.
  return [
    ...personAreaIds(person).filter((id) => !before.has(id) || after.has(id)),
    ...selected.filter((id) => !before.has(id)),
  ];
}

// Shared validation and transactions keep card contents and reminder identities authoritative.
export function commitPerson(id, draft, areaId, initial) {
  const current = id ? personById(id) : null;
  const name = draft.name.trim();
  if ((id && !current) || (areaId && !personEditorRoster(areaId)) || !name) {
    return { ok: false };
  }
  const changed = (key) => !initial || initial[key] !== draft[key];
  const birthdayChanged = ['month', 'day', 'year'].some(changed);
  const birthday =
    birthdayChanged && (draft.month || draft.day || draft.year)
      ? {
          month: Number(draft.month),
          day: Number(draft.day),
          ...(draft.year ? { year: Number(draft.year) } : {}),
        }
      : undefined;
  if (birthday && !validBirthday(birthday)) {
    return { ok: false, error: 'Enter a valid birthday month and day.' };
  }
  const next = current ?? { id: uid(), obsidian: '', cards: makePersonCards() };
  if (changed('name')) next.name = name;
  if (birthdayChanged) {
    if (birthday) next.birthday = birthday;
    else delete next.birthday;
  }
  for (const [key, limit] of Object.entries(personTextDetailLimits)) {
    if (!changed(key)) continue;
    const value = draft[key]?.trim().slice(0, limit);
    if (value) next[key] = value;
    else if (typeof next[key] === 'string') delete next[key];
  }
  if (draft.areaIds !== undefined || (!current && areaId)) {
    const selected = [...(draft.areaIds ?? []), ...(!current && areaId ? [areaId] : [])];
    const memberships = current
      ? mergePersonMemberships(current, selected, initial?.areaIds)
      : selected;
    setPersonAreaIds(next, memberships);
  }
  if (!current) {
    (ensurePeopleStore().people ??= []).push(next);
    navigateRoute(personURL(next.id));
  }
  return { ok: true };
}

export function addExistingPersonToArea(personId, areaId) {
  const person = personById(personId);
  if (!person || !personEditorRoster(areaId)) return false;
  setPersonAreaIds(person, [...personAreaIds(person), areaId]);
  return true;
}

export async function removePerson(id, valid = () => true) {
  const current = personById(id);
  const restoreId = state.restoreId;
  const submit = onEdit;
  if (
    !current ||
    !valid() ||
    !(await confirmHqAction(
      'Delete ' + current.name + ' and their cards? This removes their profile from every Area.',
      'Delete',
    ))
  )
    return false;
  if (
    !valid() ||
    !dialog.open ||
    state.restoreId !== restoreId ||
    onEdit !== submit ||
    !personById(id)
  )
    return false;
  const area = relationshipsArea();
  area.people = area.people.filter((person) => person.id !== id);
  save();
  dialog.close();
  navigateRoute(peopleDirectoryURL);
  render();
  return true;
}
/** @type {typeof import('../compat/runtime-contracts').createPersonEditorSession} */
export function createPersonEditorSession(id, renderer, areaId) {
  const opening = readPersonEditorOpening(id, areaId);
  if (!opening) return;
  const restoreId = state.restoreId;
  let active = true,
    removing = false,
    submit;
  const valid = () =>
    active &&
    dialog.open &&
    state.restoreId === restoreId &&
    (!areaId || Boolean(personEditorRoster(areaId))) &&
    (!id || Boolean(personById(id)));
  const replacing = dialog.open;
  const fields = portalEditor(
    opening.editing ? 'Edit person' : 'Add person',
    '',
    (_, submitter) => {
      if (!valid() || removing) return false;
      const existing = submitter?.dataset?.personExisting;
      if (!existing) return submit?.() ?? false;
      if (opening.editing || !opening.roster || !addExistingPersonToArea(existing, areaId)) {
        return false;
      }
      active = false;
      return true;
    },
    opening.editing ? 'Save changes' : opening.roster ? 'Create new person' : 'Add person',
  );
  const session = {
    opening,
    commit(draft) {
      if (!valid() || removing) return { ok: false };
      const result = commitPerson(id, draft, areaId, opening.initial);
      if (result.error) toast(result.error);
      if (result.ok) active = false;
      return result;
    },
    async remove() {
      if (!valid() || !id || removing) return false;
      removing = true;
      try {
        return await removePerson(id, valid);
      } finally {
        removing = false;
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
  if (replacing) fields.querySelector('input')?.focus();
  return session;
}
