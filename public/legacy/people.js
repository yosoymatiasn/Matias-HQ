const RELATIONSHIPS_ID = 'relationships';
const peopleDirectoryURL = `#${RELATIONSHIPS_ID}/people`;
const PERSON_TASK_TYPE = 'person-task';
const birthdayMonths = Array.from({ length: 12 }, (_, index) =>
  new Date(Date.UTC(2000, index, 1)).toLocaleDateString('en-US', {
    month: 'long',
    timeZone: 'UTC',
  }),
);

function relationshipsArea(data = state) {
  return data.areas.find((area) => area.id === RELATIONSHIPS_ID);
}

function personById(id) {
  return relationshipsArea()?.people?.find((person) => person.id === id);
}

function personURL(id) {
  return `#${RELATIONSHIPS_ID}/person/${encodeURIComponent(id)}`;
}

function personFromURL(route) {
  const prefix = `#${RELATIONSHIPS_ID}/person/`;
  if (typeof route !== 'string' || !route.startsWith(prefix)) return;
  try {
    return personById(decodeURIComponent(route.slice(prefix.length)));
  } catch {
    return;
  }
}

function currentPerson() {
  return personFromURL(location.hash);
}

function isPeopleDirectoryRoute() {
  return location.hash === peopleDirectoryURL;
}

function isPersonPortal(portal) {
  return relationshipsArea()?.people?.includes(portal) ?? false;
}

function makePersonCards(note = '', reminders = []) {
  const notesCard = makePortalCard('notes', 'Notes');
  notesCard.note = note;
  return [notesCard, makePortalCard('tasks', 'Reminders', reminders)];
}

function initializePeopleCards(data) {
  let changed = false;
  for (const person of relationshipsArea(data)?.people ?? []) {
    if (person.cards !== undefined) continue;
    const cards = makePersonCards(person.notes, person.reminders);
    // Keep the original reminder-list identifier for Daily history and Today’s focus.
    cards[1].legacyReminderId = person.id;
    person.cards = cards;
    delete person.notes;
    delete person.reminders;
    changed = true;
  }
  return changed;
}

function birthdayDate(birthday, year) {
  return `${String(year).padStart(4, '0')}-${String(birthday.month).padStart(2, '0')}-${String(birthday.day).padStart(2, '0')}`;
}

function validBirthday(birthday) {
  return (
    birthday &&
    Number.isInteger(birthday.month) &&
    Number.isInteger(birthday.day) &&
    (birthday.year === undefined || (Number.isInteger(birthday.year) && birthday.year >= 1)) &&
    nycValidDate(birthdayDate(birthday, birthday.year ?? 2000))
  );
}

function isObsidianPersonLink(value) {
  return typeof value === 'string' && value.startsWith('obsidian://') && safePortalLink(value);
}

function validPeople(people) {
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

function personBirthdayLabel(birthday) {
  return `${birthdayMonths[birthday.month - 1]} ${birthday.day}${birthday.year === undefined ? '' : ', ' + birthday.year}`;
}

function nextBirthday(birthday, today) {
  function inYear(year) {
    const date = birthdayDate(birthday, year);
    if (birthday.month === 2 && birthday.day === 29 && !nycValidDate(date)) {
      return birthdayDate({ month: 2, day: 28 }, year);
    }
    return date;
  }
  const year = Math.max(Number(today.slice(0, 4)), birthday.year ?? 0);
  const date = inYear(year);
  return date < today ? inYear(year + 1) : date;
}

function upcomingBirthdayEntries(today, days) {
  const end = localDateOffset(today, days);
  const birthdays = (relationshipsArea()?.people ?? [])
    .filter((person) => person.birthday)
    .map((person) => ({ person, date: nextBirthday(person.birthday, today) }))
    .filter((item) => item.date >= today && item.date <= end)
    .sort((a, b) => a.date.localeCompare(b.date) || a.person.name.localeCompare(b.person.name));
  return birthdays;
}
function renderUpcomingBirthdays(today, days) {
  const birthdays = upcomingBirthdayEntries(today, days);
  if (!birthdays.length) return '';
  return `<ul class="birthday-list">${birthdays
    .map(
      ({ person, date }) =>
        `<li><a href="${personURL(person.id)}"><span>${esc(person.name)}</span>
      <time datetime="${date}">${date === today ? 'Today' : esc(shortTaskDate(date))}</time></a></li>`,
    )
    .join('')}</ul>`;
}

function personReminderId(card) {
  return card.legacyReminderId ?? card.id;
}

function personTaskLists(data) {
  return (relationshipsArea(data)?.people ?? []).flatMap((person) =>
    person.cards
      .filter((card) => card.type === 'tasks')
      .map((card) => ({
        type: PERSON_TASK_TYPE,
        areaId: RELATIONSHIPS_ID,
        cardId: personReminderId(card),
        name: person.name,
        cardName: portalCardLabel(card),
        href: personURL(person.id),
        items: card.items,
      })),
  );
}

function personReminderList(id) {
  return personTaskLists(state).find((list) => list.cardId === id);
}

function peopleDirectoryEntries(area) {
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
function peopleDirectoryContents(people) {
  return `<ul class="people-list">${people
    .map(
      (person) =>
        `<li><a href="${person.href}">
        <span>${esc(person.name)}</span>
        ${person.open ? `<small>${person.open} ${person.open === 1 ? 'reminder' : 'reminders'}</small>` : ''}
      </a></li>`,
    )
    .join('')}
      <li><button type="button" class="panel portal-add-card compact-add" data-edit="new-person"
        aria-label="Add person" title="Add person"><span aria-hidden="true">+</span>${people.length ? '' : ' Add person'}</button></li>
    </ul>`;
}
function renderPeopleDirectory(area) {
  return `<section class="people-directory" aria-label="People directory" data-people-view="directory">
    ${peopleDirectoryContents(peopleDirectoryEntries(area))}
  </section>`;
}

function personEditButton(person) {
  return `<button type="button" id="edit-person" class="portal-icon-button portal-details" data-edit="person" data-id="${esc(person.id)}"
    aria-label="Edit ${esc(person.name)}" title="Edit person">✎</button>`;
}

function personMetadata(person) {
  return {
    birthday: person.birthday ? personBirthdayLabel(person.birthday) : '',
    obsidian: person.obsidian,
  };
}
function personMetadataContents(data) {
  return `${data.birthday ? `<span>Birthday · ${esc(data.birthday)}</span>` : ''}
    ${data.obsidian ? `<a href="${esc(data.obsidian)}">Open in Obsidian ↗</a>` : ''}`;
}
function renderPersonProfile(person) {
  return `${
    person.birthday || person.obsidian
      ? `<div class="person-meta" data-people-view="profile" data-person-id="${esc(person.id)}">
    ${personMetadataContents(personMetadata(person))}
  </div>`
      : ''
  }
  ${renderPortalCardGrid(person, personURL(person.id), person.cards)}`;
}

function editPerson(id) {
  const area = relationshipsArea();
  const person = id ? personById(id) : null;
  if (!area || (id && !person)) return;
  const birthday = person?.birthday;
  const editor = portalEditor(
    person ? 'Edit person' : 'Add person',
    `
    ${field('Name', 'personName', person?.name)}
    ${editorDisclosure(
      'Details',
      `<fieldset class="person-birthday-fields">
      <legend>Birthday</legend>
      <label>Month<select name="birthMonth">
        <option value="">—</option>
        ${birthdayMonths.map((name, index) => `<option value="${index + 1}"${birthday?.month === index + 1 ? ' selected' : ''}>${name}</option>`).join('')}
      </select></label>
      <label>Day<input type="number" name="birthDay" min="1" max="31" value="${esc(birthday?.day)}"></label>
      <label>Year<input type="number" name="birthYear" min="1" max="9999" value="${esc(birthday?.year)}"></label>
    </fieldset>
    ${optionalField('Obsidian note link', 'personObsidian', person?.obsidian)}`,
      birthday ? personBirthdayLabel(birthday) : person?.obsidian ? 'Obsidian note linked' : '',
    )}`,
    (fields) => {
      const currentArea = relationshipsArea();
      const current = id ? personById(id) : null;
      const name = fields.personName.value.trim();
      if (!currentArea || (id && !current) || !name) return false;
      const obsidian = fields.personObsidian.value.trim();
      if (obsidian && !isObsidianPersonLink(obsidian)) {
        editor.querySelector('.editor-disclosure').open = true;
        toast('Paste the note’s Obsidian URL.');
        return false;
      }
      const { birthMonth, birthDay, birthYear } = fields;
      const nextBirthday =
        birthMonth.value || birthDay.value || birthYear.value
          ? {
              month: Number(birthMonth.value),
              day: Number(birthDay.value),
              ...(birthYear.value ? { year: Number(birthYear.value) } : {}),
            }
          : undefined;
      if (nextBirthday && !validBirthday(nextBirthday)) {
        editor.querySelector('.editor-disclosure').open = true;
        toast('Enter a valid birthday month and day.');
        return false;
      }
      const next = current ?? { id: uid(), cards: makePersonCards() };
      Object.assign(next, { name, obsidian });
      if (nextBirthday) next.birthday = nextBirthday;
      else delete next.birthday;
      if (!current) {
        (currentArea.people ??= []).push(next);
        location.hash = personURL(next.id);
      }
    },
    person ? 'Save changes' : 'Add person',
    {
      secondaryAction: person
        ? '<button type="button" class="text-button nyc-delete" data-delete-person>Delete person</button>'
        : '',
    },
  );
  dialog.querySelector('[data-delete-person]')?.addEventListener('click', async () => {
    const current = personById(id);
    if (!current || !(await confirmHqAction(`Delete ${current.name} and their cards?`, 'Delete')))
      return;
    const area = relationshipsArea();
    area.people = area.people.filter((item) => item.id !== id);
    save();
    dialog.close();
    location.hash = peopleDirectoryURL;
    render();
  });
}
