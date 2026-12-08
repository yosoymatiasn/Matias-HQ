import { cacheActionRowProjection } from './action-row.js';
import { confirmHqAction, toast } from './browser-feedback.js';
import { dialog, onEdit, save, state } from './app.js';
import { uid } from '../domain/id';
import { render } from './page-render.js';
import { personDetailsSummary, personTextDetailLimits } from '../domain/person-details';
import {
  birthdayMonths,
  makePersonCards,
  peopleDirectoryURL,
  personById,
  personMetadata,
  personURL,
  relationshipsArea,
  validBirthday,
} from './people.js';
import { portalEditor } from './portal-cards.js';
export // Shared validation and transactions; card contents and reminder identities stay authoritative.
function commitPerson(id, draft) {
  const area = relationshipsArea();
  const current = id ? personById(id) : null;
  const name = draft.name.trim();
  if (!area || (id && !current) || !name)
    return {
      ok: false,
    };
  const birthday =
    draft.month || draft.day || draft.year
      ? {
          month: Number(draft.month),
          day: Number(draft.day),
          ...(draft.year
            ? {
                year: Number(draft.year),
              }
            : {}),
        }
      : undefined;
  if (birthday && !validBirthday(birthday))
    return {
      ok: false,
      error: 'Enter a valid birthday month and day.',
    };
  const next = current ?? {
    id: uid(),
    obsidian: '',
    cards: makePersonCards(),
  };
  next.name = name;
  for (const [key, limit] of Object.entries(personTextDetailLimits)) {
    const value = draft[key]?.trim().slice(0, limit);
    if (value) next[key] = value;
    else if (typeof next[key] === 'string') delete next[key];
  }
  if (birthday) next.birthday = birthday;
  else delete next.birthday;
  if (!current) {
    (area.people ??= []).push(next);
    location.hash = personURL(next.id);
  }
  return {
    ok: true,
  };
}
export async function removePerson(id, valid = () => true) {
  const current = personById(id);
  const restoreId = state.restoreId;
  const submit = onEdit;
  if (
    !current ||
    !valid() ||
    !(await confirmHqAction(`Delete ${current.name} and their cards?`, 'Delete'))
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
  location.hash = peopleDirectoryURL;
  render();
  return true;
}
/** @type {typeof import('../compat/runtime-contracts').createPersonEditorSession} */
export function createPersonEditorSession(id, renderer) {
  const area = relationshipsArea();
  const person = id ? personById(id) : undefined;
  if (!area || (id && !person)) return;
  const restoreId = state.restoreId;
  const birthday = person?.birthday;
  const enabledDetails = person ? personMetadata(person).map(({ key }) => key) : [];
  const opening = cacheActionRowProjection(new Map(), 'opening', {
    editing: Boolean(person),
    summary: personDetailsSummary(enabledDetails.length),
    enabledDetails,
    months: [...birthdayMonths],
    initial: {
      name: person?.name ?? '',
      basedIn: typeof person?.basedIn === 'string' ? person.basedIn : '',
      connection: typeof person?.connection === 'string' ? person.connection : '',
      month: String(birthday?.month ?? ''),
      day: String(birthday?.day ?? ''),
      year: String(birthday?.year ?? ''),
    },
  });
  let submit;
  const replacing = dialog.open;
  const fields = portalEditor(
    person ? 'Edit person' : 'Add person',
    '',
    () => submit?.() ?? false,
    person ? 'Save changes' : 'Add person',
  );
  let active = true,
    removing = false;
  const valid = () =>
    active &&
    dialog.open &&
    state.restoreId === restoreId &&
    Boolean(relationshipsArea()) &&
    (!id || Boolean(personById(id)));
  const session = {
    opening,
    commit(draft) {
      if (!valid() || removing)
        return {
          ok: false,
        };
      const result = commitPerson(id, draft);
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
