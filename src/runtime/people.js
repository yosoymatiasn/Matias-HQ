import { uid } from '../domain/id';
import { areaPeopleURL, RELATIONSHIPS_ID } from '../domain/people-routes';
import { comparisonRenderers } from '../compat/rendering-mode';
import {
  personDetailKeys,
  personDetailLabels,
  personDetailsSummary,
  personTextDetailLimits,
} from '../domain/person-details';
import { actionDone } from './action-schedule.js';
import { currentPortalId, day, dialog, esc, state } from './app.js';
import { field } from './editor-routing.js';
import { toast } from './browser-feedback.js';
import { validCardGridSlots } from './card-layout.js';
import { nycValidDate } from './nyc-schedules.js';
import { safePortalLink } from './obsidian-references.js';
import { commitPerson, removePerson } from './person-editor.js';
import {
  commonPortalCardTypes,
  editorDisclosure,
  makePortalCard,
  portalCardLabel,
  portalEditor,
  renderAddCardTile,
  renderPortalCardGrid,
  validPortalCards,
} from './portal-cards.js';
import {
  localDateOffset,
  shortTaskDate,
  upcomingTaskEntries,
  validTaskItem,
} from './task-dates.js';
export { RELATIONSHIPS_ID };
export const peopleDirectoryURL = areaPeopleURL(RELATIONSHIPS_ID);
export const PERSON_TASK_TYPE = 'person-task';
export let birthdayMonths;
export function relationshipsArea(data = state) {
  return data.areas.find((area) => area.id === RELATIONSHIPS_ID);
}
export function personById(id) {
  return relationshipsArea()?.people?.find((person) => person.id === id);
}
export function personURL(id) {
  return `#${RELATIONSHIPS_ID}/person/${encodeURIComponent(id)}`;
}
export function personFromURL(route) {
  const prefix = `#${RELATIONSHIPS_ID}/person/`;
  if (typeof route !== 'string' || !route.startsWith(prefix)) return;
  try {
    return personById(decodeURIComponent(route.slice(prefix.length)));
  } catch {
    return;
  }
}
export function currentPerson() {
  return personFromURL(location.hash);
}
export function areaHasPeopleTab(area) {
  return (
    area?.id === RELATIONSHIPS_ID || (area?.peopleTab === true && Boolean(relationshipsArea()))
  );
}
export function isPeopleDirectoryRoute(
  area = state.areas.find(({ id }) => id === currentPortalId()),
) {
  return Boolean(area && areaHasPeopleTab(area) && location.hash === areaPeopleURL(area.id));
}
export function isPersonPortal(portal) {
  return relationshipsArea()?.people?.includes(portal) ?? false;
}
export function makePersonCards(note = '', reminders = []) {
  const notesCard = makePortalCard('notes', 'Notes');
  notesCard.note = note;
  return [notesCard, makePortalCard('tasks', 'Reminders', reminders)];
}
function migratePersonLinks(person) {
  const links = [];
  const reference = typeof person.referenceLink === 'string' ? person.referenceLink.trim() : '';
  if (reference && safePortalLink(reference)) {
    links.push({ name: 'Reference link', url: reference });
    delete person.referenceLink;
  }
  if (isObsidianPersonLink(person.obsidian)) {
    links.push({ name: 'Obsidian note', url: person.obsidian.trim() });
    person.obsidian = '';
  }
  if (!links.length) return false;

  const cards = person.cards.filter((card) => card.type === 'links');
  for (const link of links) {
    if (
      cards.some((card) =>
        card.items.some((item) => typeof item.url === 'string' && item.url.trim() === link.url),
      )
    )
      continue;
    if (!cards.length) {
      const card = makePortalCard('links', 'Links');
      cards.push(card);
      person.cards.push(card);
    }
    cards[0].items.push({ id: uid(), ...link });
  }
  return true;
}
export function initializePeopleCards(data) {
  let changed = false;
  for (const person of relationshipsArea(data)?.people ?? []) {
    if (person.cards === undefined) {
      const cards = makePersonCards(person.notes, person.reminders);
      // Keep the original reminder-list identifier for Daily history and Today’s focus.
      cards[1].legacyReminderId = person.id;
      person.cards = cards;
      delete person.notes;
      delete person.reminders;
      changed = true;
    }
    if (migratePersonLinks(person)) changed = true;
  }
  return changed;
}
export function birthdayDate(birthday, year) {
  return `${String(year).padStart(4, '0')}-${String(birthday.month).padStart(2, '0')}-${String(birthday.day).padStart(2, '0')}`;
}
export function validBirthday(birthday) {
  return (
    birthday &&
    Number.isInteger(birthday.month) &&
    Number.isInteger(birthday.day) &&
    (birthday.year === undefined || (Number.isInteger(birthday.year) && birthday.year >= 1)) &&
    nycValidDate(birthdayDate(birthday, birthday.year ?? 2000))
  );
}
export function isObsidianPersonLink(value) {
  return typeof value === 'string' && value.startsWith('obsidian://') && safePortalLink(value);
}
export function validPeople(people) {
  if (people === undefined) return true;
  if (
    !Array.isArray(people) ||
    !people.every(
      (person) =>
        person &&
        typeof person.id === 'string' &&
        person.id.length > 0 &&
        typeof person.name === 'string' &&
        person.name.trim().length > 0 &&
        typeof person.obsidian === 'string' &&
        (!person.obsidian || isObsidianPersonLink(person.obsidian)) &&
        (person.birthday === undefined || validBirthday(person.birthday)) &&
        validCardGridSlots(person.slots) &&
        (person.cards === undefined
          ? typeof person.notes === 'string' &&
            Array.isArray(person.reminders) &&
            person.reminders.every(validTaskItem) &&
            new Set(person.reminders.map((item) => item.id)).size === person.reminders.length
          : validPortalCards(person.cards, true) &&
            person.cards.every(
              (card) =>
                commonPortalCardTypes.includes(card.type) &&
                (card.legacyReminderId === undefined ||
                  (card.type === 'tasks' && card.legacyReminderId === person.id)),
            )),
    ) ||
    new Set(people.map((person) => person.id)).size !== people.length
  )
    return false;
  const listIds = people.flatMap((person) =>
    person.cards === undefined
      ? [person.id]
      : person.cards.filter((card) => card.type === 'tasks').map(personReminderId),
  );
  return new Set(listIds).size === listIds.length;
}
export function personBirthdayLabel(birthday) {
  return `${birthdayMonths[birthday.month - 1]} ${birthday.day}${birthday.year === undefined ? '' : ', ' + birthday.year}`;
}
export function nextBirthday(birthday, today) {
  function inYear(year) {
    const date = birthdayDate(birthday, year);
    if (birthday.month === 2 && birthday.day === 29 && !nycValidDate(date)) {
      return birthdayDate(
        {
          month: 2,
          day: 28,
        },
        year,
      );
    }
    return date;
  }
  const year = Math.max(Number(today.slice(0, 4)), birthday.year ?? 0);
  const date = inYear(year);
  return date < today ? inYear(year + 1) : date;
}
export function upcomingBirthdayEntries(today, days) {
  const end = localDateOffset(today, days);
  const birthdays = (relationshipsArea()?.people ?? [])
    .filter((person) => person.birthday)
    .map((person) => ({
      person,
      date: nextBirthday(person.birthday, today),
    }))
    .filter((item) => item.date >= today && item.date <= end)
    .sort((a, b) => a.date.localeCompare(b.date) || a.person.name.localeCompare(b.person.name));
  return birthdays;
}
export function renderUpcomingBirthdays(today, days) {
  const birthdays = upcomingBirthdayEntries(today, days);
  if (!birthdays.length) return '';
  return `<ul class="birthday-list">${birthdays
    .map(
      ({ person, date }) => `<li><a href="${personURL(person.id)}"><span>${esc(person.name)}</span>
      <time datetime="${date}">${date === today ? 'Today' : esc(shortTaskDate(date))}</time></a></li>`,
    )
    .join('')}</ul>`;
}
export function personReminderId(card) {
  return card.legacyReminderId ?? card.id;
}
export function personTaskLists(data) {
  return (relationshipsArea(data)?.people ?? []).flatMap((person) =>
    person.cards
      .filter((card) => card.type === 'tasks')
      .map((card) => ({
        type: PERSON_TASK_TYPE,
        areaId: RELATIONSHIPS_ID,
        cardId: personReminderId(card),
        name: person.name,
        cardName: portalCardLabel(card),
        showCompletionsInHistory: card.showCompletionsInHistory,
        href: personURL(person.id),
        items: card.items,
      })),
  );
}
export function personReminderList(id) {
  return personTaskLists(state).find((list) => list.cardId === id);
}
export function peopleDirectoryEntries(area) {
  return [...(area.people ?? [])]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((person) => ({
      id: person.id,
      name: person.name,
      href: personURL(person.id),
      open: person.cards
        .filter((card) => card.type === 'tasks')
        .flatMap((card) =>
          card.items.filter(
            (item) => !actionDone(item, PERSON_TASK_TYPE, RELATIONSHIPS_ID, personReminderId(card)),
          ),
        ).length,
    }));
}
export function peopleDirectoryUpcoming(now = new Date()) {
  const today = day(now);
  const days = 30;
  const birthdays = upcomingBirthdayEntries(today, days).map(({ person, date }) => ({
    id: 'birthday:' + person.id,
    title: person.name + '’s birthday',
    href: personURL(person.id),
    date,
  }));
  const followUps = upcomingTaskEntries([[RELATIONSHIPS_ID]], today, days, {
    routines: false,
    hideFocused: false,
    currentDailyOnly: false,
    now,
  })
    .filter(({ list }) => list.type === PERSON_TASK_TYPE)
    .map(({ item, list, date }) => ({
      id: 'follow-up:' + list.cardId + ':' + item.id,
      title: list.name + ' · ' + item.text,
      href: list.href,
      date,
    }));
  return [...birthdays, ...followUps]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((entry) => ({
      ...entry,
      dateLabel: entry.date === today ? 'Today' : shortTaskDate(entry.date),
    }));
}
export function peopleDirectoryContents(people, upcoming) {
  const names = people.length
    ? `<ul class="people-list">${people
        .map(
          (person) => `<li><a href="${person.href}">
            <span>${esc(person.name)}</span>
            ${person.open ? `<small>${person.open} ${person.open === 1 ? 'reminder' : 'reminders'}</small>` : ''}
          </a></li>`,
        )
        .join('')}</ul>`
    : '';
  const events = upcoming.length
    ? `<section class="people-upcoming" aria-label="Coming up">
        <h2>Coming up</h2>
        <ul class="birthday-list">${upcoming.map(({ title, href, date, dateLabel }) => `<li><a href="${href}"><span>${esc(title)}</span><time datetime="${date}">${esc(dateLabel)}</time></a></li>`).join('')}</ul>
      </section>`
    : '';
  return `<div class="people-roster">
    <div class="people-directory-header">
      ${people.length ? '<span class="people-roster-label">Name</span>' : '<p>Start with a name. Birthdays and dated reminders show up here when they’re coming up.</p>'}
    </div>
    ${names}
  </div>
  ${events}
  ${renderAddCardTile('new-person', 'Add person')}`;
}
export function renderPeopleDirectory(area) {
  return `<section class="people-directory" aria-label="People directory" data-people-view="directory">
    ${peopleDirectoryContents(peopleDirectoryEntries(area), peopleDirectoryUpcoming())}
  </section>`;
}
export function personEditButton(person) {
  return `<button type="button" id="edit-person" class="portal-icon-button portal-details" data-edit="person" data-id="${esc(person.id)}"
    aria-label="Edit ${esc(person.name)}" title="Edit person">✎</button>`;
}
export function personMetadata(person) {
  const details = [];
  for (const key of personDetailKeys) {
    const source = person[key];
    const value =
      key === 'birthday'
        ? source && personBirthdayLabel(source)
        : typeof source === 'string' && source.trim();
    if (value) details.push({ key, label: personDetailLabels[key], value });
  }
  return details;
}
export function personMetadataContents(details) {
  return details
    .map(({ label, value }) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`)
    .join('');
}
export function renderPersonProfile(person) {
  const details = personMetadata(person);
  return `${
    details.length
      ? `<dl class="person-meta" aria-label="Person details" data-people-view="profile" data-person-id="${esc(person.id)}">
    ${personMetadataContents(details)}
  </dl>`
      : ''
  }
  ${renderPortalCardGrid(person, personURL(person.id), person.cards)}`;
}
function editPersonDetailsMarkup(person) {
  const birthday = person.birthday;
  const enabled = new Set(personMetadata(person).map(({ key }) => key));
  const birthdayFields = `<fieldset class="person-birthday-fields">
      <legend>Birthday</legend>
      <label>Month<select name="birthMonth">
        <option value="">—</option>
        ${birthdayMonths.map((name, index) => `<option value="${index + 1}"${birthday?.month === index + 1 ? ' selected' : ''}>${name}</option>`).join('')}
      </select></label>
      <label>Day<input type="number" name="birthDay" min="1" max="31" value="${esc(birthday?.day)}"></label>
      <label>Year (optional)<input type="number" name="birthYear" min="1" max="9999" value="${esc(birthday?.year)}"></label>
    </fieldset>`;
  const fields = personDetailKeys
    .map((key) => {
      const label = personDetailLabels[key];
      const value = typeof person[key] === 'string' ? person[key] : '';
      const input =
        key === 'birthday'
          ? birthdayFields
          : `<label>${label}<input name="${key}" value="${esc(value)}" maxlength="${personTextDetailLimits[key]}"></label>`;
      return `<div class="person-detail" data-person-detail="${key}"${enabled.has(key) ? '' : ' hidden'}>
        ${input}
        <button type="button" class="text-button" aria-label="Remove ${label.toLowerCase()}" data-remove-person-detail="${key}">Remove</button>
      </div>`;
    })
    .join('');
  const choices = personDetailKeys
    .map(
      (key) =>
        `<button type="button" class="text-button" data-add-person-detail="${key}"${enabled.has(key) ? ' hidden' : ''}>Add ${personDetailLabels[key].toLowerCase()}</button>`,
    )
    .join('');
  return editorDisclosure(
    'Optional details',
    fields + `<div class="person-detail-choices">${choices}</div>`,
    personDetailsSummary(enabled.size),
  );
}
export function editPerson(id) {
  if (window.hqBridge?.tryPersonEditor(id)) return;
  if (!comparisonRenderers) return;
  const area = relationshipsArea();
  const person = id ? personById(id) : null;
  if (!area || (id && !person)) return;
  const editor = portalEditor(
    person ? 'Edit person' : 'Add person',
    field('Name', 'personName', person?.name) + editPersonDetailsMarkup(person ?? {}),
    (fields) => {
      const result = commitPerson(id, {
        name: fields.personName.value,
        month: fields.birthMonth.value,
        day: fields.birthDay.value,
        year: fields.birthYear.value,
        basedIn: fields.basedIn?.value,
        connection: fields.connection?.value,
      });
      if (result.error) {
        editor.querySelector('.editor-disclosure').open = true;
        toast(result.error);
      }
      return result.ok;
    },
    person ? 'Save changes' : 'Add person',
    {
      secondaryAction: person
        ? '<button type="button" class="text-button nyc-delete" data-delete-person>Delete person</button>'
        : '',
    },
  );
  for (const key of personDetailKeys) {
    const section = editor.querySelector(`[data-person-detail="${key}"]`);
    const add = editor.querySelector(`[data-add-person-detail="${key}"]`);
    add?.addEventListener('click', () => {
      section.hidden = false;
      add.hidden = true;
      section.querySelector('input, select')?.focus();
    });
    section?.querySelector('[data-remove-person-detail]')?.addEventListener('click', () => {
      for (const control of section.querySelectorAll('input, select')) control.value = '';
      section.hidden = true;
      add.hidden = false;
      add.focus();
    });
  }
  dialog.querySelector('[data-delete-person]')?.addEventListener('click', () => {
    void removePerson(id);
  });
}
let initialized = false;
export function initializePeopleModule() {
  if (initialized) return;
  initialized = true;
  birthdayMonths = Array.from(
    {
      length: 12,
    },
    (_, index) =>
      new Date(Date.UTC(2000, index, 1)).toLocaleDateString('en-US', {
        month: 'long',
        timeZone: 'UTC',
      }),
  );
}
