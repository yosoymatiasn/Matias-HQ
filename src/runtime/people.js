import { currentRoute, routeHref } from '../app/navigation';
import { uid } from '../domain/id';
import { areaNavigationHref, areaRosterHref } from '../domain/area-routes';
import {
  areaPeopleURL,
  isPeopleDirectoryStore,
  peopleDirectoryURL,
  RELATIONSHIPS_ID,
} from '../domain/people-routes';
import { comparisonRenderers } from '../compat/rendering-mode';
import {
  matchingPeople,
  personDetailKeys,
  personDetailLabels,
  personDetailsSummary,
  personSearchText,
  personTextDetailLimits,
} from '../domain/person-details';
import { actionDone } from './action-schedule.js';
import { currentPortalId, day, dialog, makeArea, state } from './app.js';
import { esc } from './html.js';
import { field } from './editor-routing.js';
import { toast } from './browser-feedback.js';
import { validCardGridSlots } from './card-layout.js';
import { nycValidDate } from './nyc-schedules.js';
import { safePortalLink } from '../domain/obsidian-references';
import {
  addExistingPersonToArea,
  commitPerson,
  readPersonEditorOpening,
  removePerson,
} from './person-editor.js';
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
export { peopleDirectoryURL, RELATIONSHIPS_ID };
export const PERSON_TASK_TYPE = 'person-task';
export let birthdayMonths;
export function relationshipsArea(data = state) {
  return data.areas.find((area) => area.id === RELATIONSHIPS_ID);
}
export function ensurePeopleStore() {
  const existing = relationshipsArea();
  if (existing) return existing;
  const directory = {
    ...makeArea(RELATIONSHIPS_ID, 'People', '○', ''),
    cards: [],
    people: [],
    peopleHome: true,
  };
  state.areas.push(directory);
  return directory;
}
export function peopleAreaOptions(data = state) {
  return data.areas
    .filter((area) => !isPeopleDirectoryStore(area))
    .map(({ id, name }) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
function normalizedPersonAreaIds(ids, data) {
  if (!Array.isArray(ids)) return [];
  const valid = new Set(
    data.areas.filter((area) => !isPeopleDirectoryStore(area)).map(({ id }) => id),
  );
  return [...new Set(ids.filter((id) => valid.has(id)))];
}
export function personAreaIds(person, data = state) {
  return normalizedPersonAreaIds(person?.areaIds, data);
}
function writePersonAreaIds(person, areaIds) {
  const previous = person.areaIds;
  if (!areaIds.length) {
    if (!Array.isArray(previous)) return false;
    delete person.areaIds;
  } else {
    if (
      Array.isArray(previous) &&
      previous.length === areaIds.length &&
      areaIds.every((id, i) => previous[i] === id)
    )
      return false;
    person.areaIds = areaIds;
  }
  return true;
}
export function setPersonAreaIds(person, ids, data = state) {
  const additions = new Set(normalizedPersonAreaIds(ids, data));
  const next = [...additions];
  for (const id of personAreaIds(person, data)) additions.delete(id);
  for (const area of data.areas) {
    if (additions.has(area.id) && !areaHasPeopleTab(area)) area.peopleTab = true;
  }
  return writePersonAreaIds(person, next);
}
export function clearPeopleAreaMemberships(areaId) {
  for (const person of relationshipsArea()?.people ?? []) {
    if (Array.isArray(person.areaIds) && person.areaIds.includes(areaId)) {
      writePersonAreaIds(
        person,
        personAreaIds(person).filter((id) => id !== areaId),
      );
    }
  }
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
  return personFromURL(currentRoute());
}
export function rememberPersonRoster(previous, current) {
  if (
    !personFromURL(current) ||
    !window.history?.replaceState ||
    window.history.state?.hqPersonRoster
  )
    return;
  const area = state.areas.find((candidate) => peopleRosterMatches(candidate, previous));
  if (!area) return;
  window.history.replaceState(
    {
      ...window.history.state,
      hqPersonRoster: { areaId: area.id, restoreId: state.restoreId },
    },
    '',
  );
}
export function personReturnLink() {
  const roster = window.history?.state?.hqPersonRoster;
  const area =
    roster && roster.restoreId === state.restoreId
      ? state.areas.find(
          (candidate) => candidate.id === roster.areaId && areaHasPeopleTab(candidate),
        )
      : undefined;
  return area
    ? { href: areaRosterHref(area), label: 'Back to ' + area.name + ' People' }
    : { href: peopleDirectoryURL, label: 'Back to People' };
}
export function areaHasPeopleTab(area) {
  return Boolean(
    area &&
    !isPeopleDirectoryStore(area) &&
    (area.id === RELATIONSHIPS_ID || area.peopleTab === true),
  );
}
function peopleRosterMatches(area, hash) {
  return (
    areaHasPeopleTab(area) && (hash === areaRosterHref(area) || hash === areaPeopleURL(area.id))
  );
}
export function isPeopleDirectoryRoute(
  area = state.areas.find(({ id }) => id === currentPortalId()),
) {
  return currentRoute() === peopleDirectoryURL || peopleRosterMatches(area, currentRoute());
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
    if (writePersonAreaIds(person, personAreaIds(person, data))) changed = true;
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
      ({
        person,
        date,
      }) => `<li><a href="${routeHref(personURL(person.id))}"><span>${esc(person.name)}</span>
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
function peopleAreaLinks() {
  return state.areas
    .filter((area) => !isPeopleDirectoryStore(area))
    .map((area) => ({
      id: area.id,
      name: area.name,
      href: areaHasPeopleTab(area) ? areaRosterHref(area) : areaNavigationHref(area),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
export function personAreaLinks(person, areas = peopleAreaLinks()) {
  const ids = new Set(personAreaIds(person));
  return areas.filter(({ id }) => ids.has(id));
}
export function peopleDirectoryProjection(areaId) {
  const areas = peopleAreaLinks();
  const area = areas.find(({ id }) => id === areaId);
  if (
    areaId !== undefined &&
    (!area || !areaHasPeopleTab(state.areas.find(({ id }) => id === areaId)))
  )
    return null;
  const directory = relationshipsArea()?.people ?? [];
  const unassigned = area && directory.some((person) => !personAreaIds(person).length);
  const emptyMessage = area
    ? unassigned
      ? 'People without an Area are in All people. Choose Add person and type a name to add an existing profile here.'
      : 'Choose Add person to create a profile or add someone from All people.'
    : 'Start with a name. Birthdays and dated reminders show up here when they’re coming up.';
  const people = [...directory]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((person) => ({
      id: person.id,
      name: person.name,
      href: personURL(person.id),
      areas: personAreaLinks(person, areas),
      open: person.cards
        .filter((card) => card.type === 'tasks')
        .flatMap((card) =>
          card.items.filter(
            (item) => !actionDone(item, PERSON_TASK_TYPE, RELATIONSHIPS_ID, personReminderId(card)),
          ),
        ).length,
    }))
    .filter((person) => !area || person.areas.some(({ id }) => id === area.id));
  const groups = area
    ? []
    : [
        ...areas.map((area) => ({
          area,
          people: people.filter((person) => person.areas.includes(area)),
        })),
        { people: people.filter((person) => !person.areas.length) },
      ].filter(({ people }) => people.length);
  const memberHrefs = area ? new Set(people.map(({ href }) => href)) : null;
  return {
    kind: 'directory',
    area,
    directoryHref: peopleDirectoryURL,
    emptyMessage,
    people,
    groups,
    upcoming: peopleDirectoryUpcoming().filter(({ href }) => !memberHrefs || memberHrefs.has(href)),
  };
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
function peopleRosterList(people, area) {
  return `<ul class="people-list">${people
    .map((person) => {
      const names = person.areas.map(({ name }) => name).join(', ');
      return `<li class="panel people-card" data-card-compact data-people-entry="${esc(personSearchText([person.name, names].join(' ')))}">
        <a href="${routeHref(person.href)}">
          <span class="people-entry-copy">
            <span class="people-entry-name">${esc(person.name)}</span>
            ${person.open ? `<small>${person.open} ${person.open === 1 ? 'reminder' : 'reminders'}</small>` : ''}
          </span>
        </a>
        ${area ? `<button type="button" class="text-button people-remove" data-people-remove="${esc(person.id)}" aria-label="${esc('Remove ' + person.name + ' from ' + area.name)}">Remove from Area</button>` : ''}
      </li>`;
    })
    .join('')}</ul>`;
}
export function peopleDirectoryContents({
  area,
  directoryHref,
  emptyMessage,
  people,
  groups,
  upcoming,
}) {
  const controls = area
    ? `<h2>People</h2><a class="text-button people-directory-link" href="${routeHref(directoryHref)}">All people</a>`
    : people.length
      ? `<div class="people-search"><input type="search" aria-label="Search people" placeholder="Search people" data-people-query></div>
        <div class="people-view-modes" role="group" aria-label="Browse people">
          <button type="button" class="text-button" data-people-mode="everyone" aria-pressed="true">Everyone</button>
          <button type="button" class="text-button" data-people-mode="areas" aria-pressed="false">By Area</button>
        </div>`
      : '';
  const names = !people.length
    ? ''
    : `<div data-people-panel="everyone">
    ${peopleRosterList(people, area)}
  </div>
  ${
    area
      ? ''
      : `<div data-people-panel="areas" hidden>${groups
          .map(
            ({ area, people }) => `<section class="people-roster-group" data-people-group>
      <h2>${area ? `<a href="${routeHref(area.href)}">${esc(area.name)}</a>` : 'No Area'}</h2>
      ${peopleRosterList(people)}
    </section>`,
          )
          .join('')}</div>
  <p class="people-no-results" data-people-empty role="status" hidden>No matching people.</p>`
  }`;
  const events = upcoming.length
    ? `<section class="panel people-upcoming" aria-label="Coming up">
        <h2>Coming up</h2>
        <ul class="birthday-list">${upcoming.map(({ title, href, date, dateLabel }) => `<li><a href="${routeHref(href)}"><span>${esc(title)}</span><time datetime="${date}">${esc(dateLabel)}</time></a></li>`).join('')}</ul>
      </section>`
    : '';
  return `${events}
  <div class="people-roster">
    <div class="people-directory-header">${controls}${people.length ? '' : `<p>${esc(emptyMessage)}</p>`}</div>
    ${names}
  </div>
  ${renderAddCardTile('new-person', 'Add person')}`;
}
export function renderPeopleDirectory(areaId) {
  const snapshot = peopleDirectoryProjection(areaId);
  if (!snapshot) return '';
  return `<section class="people-directory" aria-label="People" data-people-view="directory"${areaId ? ` data-area-id="${esc(areaId)}"` : ''}>
    ${peopleDirectoryContents(snapshot)}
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
function editPersonDetailsMarkup(person, opening) {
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
  const areas = opening.areas.filter(({ id }) => id !== opening.roster?.id || opening.editing);
  const areaCount = areas.filter(({ id }) => opening.initial.areaIds.includes(id)).length;
  const areaOptions = areas.length
    ? editorDisclosure(
        'Area membership',
        `<fieldset class="person-area-options" aria-label="Area membership">
      ${areas.map(({ id, name }) => `<label><input type="checkbox" name="personAreaIds" value="${esc(id)}"${opening.initial.areaIds.includes(id) ? ' checked' : ''}>${esc(name)}</label>`).join('')}
    </fieldset>`,
        areaCount ? String(areaCount) : '',
      )
    : '';
  return (
    editorDisclosure(
      'Optional details',
      fields + `<div class="person-detail-choices">${choices}</div>`,
      personDetailsSummary(enabled.size),
    ) + areaOptions
  );
}
export function editPerson(id, areaId) {
  if (window.hqBridge?.tryPersonEditor(id, areaId)) return;
  if (!comparisonRenderers) return;
  const person = id ? personById(id) : null;
  const opening = readPersonEditorOpening(id, areaId);
  if (!opening) return;
  const restoreId = state.restoreId;
  const roster = opening.editing ? null : opening.roster;
  const context = roster
    ? `<p class="person-roster-context">Adding to <strong>${esc(roster.name)}</strong></p>`
    : '';
  const suggestions = roster
    ? '<section class="person-existing-results" aria-label="Existing people" hidden></section>'
    : '';
  const editor = portalEditor(
    person ? 'Edit person' : 'Add person',
    context +
      field('Name', 'personName', person?.name) +
      suggestions +
      editPersonDetailsMarkup(person ?? {}, opening),
    (fields, submitter) => {
      if (state.restoreId !== restoreId) return false;
      const existing = submitter?.dataset?.personExisting;
      if (existing) return Boolean(roster && addExistingPersonToArea(existing, areaId));
      const result = commitPerson(
        id,
        {
          name: fields.personName.value,
          month: fields.birthMonth.value,
          day: fields.birthDay.value,
          year: fields.birthYear.value,
          basedIn: fields.basedIn?.value,
          connection: fields.connection?.value,
          areaIds: [...editor.querySelectorAll('[name="personAreaIds"]:checked')].map(
            ({ value }) => value,
          ),
        },
        areaId,
        opening.initial,
      );
      if (result.error) {
        editor.querySelector('.editor-disclosure').open = true;
        toast(result.error);
      }
      return result.ok;
    },
    person ? 'Save changes' : roster ? 'Create new person' : 'Add person',
    {
      secondaryAction: person
        ? '<button type="button" class="text-button nyc-delete" data-delete-person>Delete person</button>'
        : '',
    },
  );
  if (roster) {
    const name = editor.querySelector('[name="personName"]');
    const results = editor.querySelector('.person-existing-results');
    name?.addEventListener('input', () => {
      const matches = matchingPeople(opening.people, name.value);
      results.hidden = !matches.length;
      results.innerHTML = matches.length
        ? `<p>Existing people</p><ul>${matches
            .map(
              (person) =>
                `<li><span><strong>${esc(person.name)}</strong>
              <small>${esc(person.areaNames.join(', ') || 'No Area')}</small></span>
              <button type="submit" class="text-button" data-person-existing="${esc(person.id)}"
                formnovalidate ${person.inRoster ? 'disabled' : 'aria-label="' + esc('Add ' + person.name + ' to ' + roster.name) + '"'}>
                ${esc(person.inRoster ? 'Already in ' + roster.name : 'Add to ' + roster.name)}
              </button></li>`,
            )
            .join('')}</ul>`
        : '';
    });
    name?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !results.hidden) event.preventDefault();
    });
  }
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
