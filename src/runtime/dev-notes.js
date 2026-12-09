import { routeHref } from '../app/navigation';
import { day, queueInlineEdit, save, saveInlineEdits, state, storageOK } from './app.js';
import { esc } from './html.js';
import { uid } from '../domain/id';
import {
  areaPeopleURL,
  canonicalPeopleHref,
  isPeopleDirectoryStore,
} from '../domain/people-routes';
import { dailyRoutineURL } from './daily-routines.js';
import { nycValidDate } from './nyc-schedules.js';
import { NYC_ROUTE } from './nyc.js';
import { areaHasPeopleTab, peopleDirectoryURL, personURL, relationshipsArea } from './people.js';
import { PINBOARD_ROUTE } from './pinboard.js';
import { portalCardLabel } from './portal-cards.js';
import { portalTabURL } from './portal-tabs.js';
import { shortTaskDate } from './task-dates.js';
/** @type {typeof import('../compat/runtime-contracts').devPanel} */
export let devPanel;
export let devContent;
export let devBoardForm;
export let devBoardEdit;
export let devCapture;
export let devList;
export let devInbox;
export let devHistory;
export let devDoneList;
export let devUndo;
export let deletedDevNote;
export let devMessage;
export function trelloBoardUrl(value) {
  if (typeof value !== 'string') return;
  try {
    const url = new URL(value.trim());
    if (
      url.origin !== 'https://trello.com' ||
      url.username ||
      url.password ||
      !/^\/b\/[A-Za-z0-9]{8}(?:\/[A-Za-z0-9_-]+)?\/?$/.test(url.pathname)
    )
      return;
    return url.origin + url.pathname.replace(/\/$/, '');
  } catch {}
}
export function validDevNotes(dev) {
  if (dev === undefined) return true;
  if (
    !dev ||
    typeof dev.board !== 'string' ||
    (dev.board && trelloBoardUrl(dev.board) !== dev.board) ||
    !Array.isArray(dev.notes)
  )
    return false;
  return (
    dev.notes.every(
      (note) =>
        note &&
        typeof note.id === 'string' &&
        note.id &&
        typeof note.text === 'string' &&
        note.text.trim() &&
        note.text.length <= 3000 &&
        nycValidDate(note.date) &&
        (note.doneDate === undefined || nycValidDate(note.doneDate)) &&
        (note.page === undefined ||
          (typeof note.page === 'string' && /^#[^\s?#]{1,599}$/.test(note.page))),
    ) && new Set(dev.notes.map((note) => note.id)).size === dev.notes.length
  );
}
export function devLinkedPages() {
  const pages = new Map([
    ['#home', 'Dashboard'],
    [PINBOARD_ROUTE, 'Pinboard'],
    [NYC_ROUTE, 'Around Town'],
    [peopleDirectoryURL, 'People'],
  ]);
  for (const area of state.areas) {
    if (isPeopleDirectoryStore(area)) continue;
    pages.set(portalTabURL(area.id), area.name);
    const peopleHref = areaPeopleURL(area.id);
    if (areaHasPeopleTab(area)) pages.set(peopleHref, `${area.name} · People`);
    for (const tab of area.tabs ?? [])
      pages.set(portalTabURL(area.id, tab.id), `${area.name} · ${tab.title}`);
    for (const card of area.cards) {
      if (card.legacyRoutineId)
        pages.set(dailyRoutineURL(card.legacyRoutineId), portalCardLabel(card));
    }
  }
  for (const person of relationshipsArea()?.people ?? [])
    pages.set(personURL(person.id), `People · ${person.name}`);
  return pages;
}
export function renderDevNote(note, pages) {
  const date = note.doneDate ?? note.date;
  const href = canonicalPeopleHref(note.page ?? '');
  const page = pages.get(href);
  return `<li class="dev-note" data-dev-entry="${esc(note.id)}">
    <button type="button" class="dev-note-check" data-dev-toggle aria-label="${note.doneDate ? 'Reopen note' : 'Mark note done'}"
      title="${note.doneDate ? 'Reopen note' : 'Mark done'}"><span aria-hidden="true">✓</span></button>
    <div class="dev-note-body">
      <textarea rows="1" maxlength="3000" data-dev-note="${esc(note.id)}" aria-label="Edit Dev note">${esc(note.text)}</textarea>
      <div class="dev-note-meta">
        <time datetime="${date}">${date === day() ? 'Today' : shortTaskDate(date)}</time>
        ${page ? `<a class="dev-note-page" href="${esc(routeHref(href))}" data-dev-page-link>${esc(page)} <span aria-hidden="true">›</span></a>` : note.page ? '<span>Page unavailable</span>' : ''}
        <button type="button" class="portal-icon-button dev-note-delete" data-dev-remove aria-label="Delete note" title="Delete note"><span aria-hidden="true">×</span></button>
      </div>
    </div>
  </li>`;
}
export function editDevBoard(open) {
  if (window.hqBridge?.editDevBoard(open)) return;
  devBoardForm.hidden = !open;
  devBoardEdit.setAttribute('aria-expanded', String(open));
  if (open) {
    devBoardForm.elements.board.value = state.dev?.board ?? '';
    devBoardForm.querySelector('[data-dev-board-error]').textContent = '';
    devBoardForm.elements.board.focus();
  }
}
/** @type {typeof import('../compat/runtime-contracts').renderDevNotes} */
export function renderDevNotes() {
  if (window.hqBridge?.refreshDevPanel()) return;
  const board = state.dev?.board ?? '';
  const link = devPanel.querySelector('[data-dev-board-link]');
  link.hidden = !board;
  if (board) link.href = board;
  else link.removeAttribute('href');
  devBoardEdit.textContent = board ? '✎' : 'Link Trello';
  devBoardEdit.classList.toggle('portal-icon-button', Boolean(board));
  devBoardEdit.setAttribute('aria-label', board ? 'Edit Trello board link' : 'Link Trello');
  devBoardEdit.title = board ? 'Edit Trello board link' : '';
  if (
    devInbox.contains(document.activeElement) &&
    document.activeElement.matches('[data-dev-note]')
  )
    return;
  const pages = devLinkedPages();
  const notes = state.dev?.notes ?? [];
  const open = notes.filter((note) => !note.doneDate);
  const done = notes
    .filter((note) => note.doneDate)
    .sort((a, b) => b.doneDate.localeCompare(a.doneDate));
  devPanel.querySelector('[data-dev-open-notes]').hidden = !open.length;
  devList.innerHTML = open.map((note) => renderDevNote(note, pages)).join('');
  devDoneList.innerHTML = done.map((note) => renderDevNote(note, pages)).join('');
  devPanel.querySelector('[data-dev-history-label]').textContent = `Done (${done.length})`;
  devHistory.hidden = !done.length;
  if (!done.length) devHistory.open = false;
}
/** @type {typeof import('../compat/runtime-contracts').devStatus} */
export function devStatus(message) {
  devMessage = message;
  if (window.hqBridge?.refreshDevPanel()) return;
  devUndo.hidden = !deletedDevNote;
  devPanel
    .querySelector('[data-dev-feedback]')
    .classList.toggle('visually-hidden', storageOK && !deletedDevNote);
  devPanel.querySelector('[data-dev-status]').textContent = storageOK
    ? message
    : 'Browser storage is unavailable. Export a backup to keep this change.';
}
export function initializeDevNotes() {
  const devOpen = document.querySelector('#dev-open');
  let opener = devOpen;
  const draft = devCapture.elements.note;
  const noteRow = (id) =>
    [...devInbox.querySelectorAll('[data-dev-entry]')].find((row) => row.dataset.devEntry === id);
  const open = (button) => {
    if (devPanel.open) return;
    opener = button;
    editDevBoard(false);
    renderDevNotes();
    devPanel.showModal();
    if (devPanel.dataset.reactDevPanel !== undefined) devPanel.querySelector('#dev-draft').focus();
    devContent.scrollTop = 0;
  };
  devOpen.addEventListener('click', () => open(devOpen));
  document.querySelector('#sidebar').addEventListener('click', (event) => {
    const button = event.target.closest('#sidebar-dev-open');
    if (button) open(button);
  });
  devPanel.querySelector('[data-sandbox-nav]').addEventListener('click', () => devPanel.close());
  devPanel.addEventListener('close', () => {
    saveInlineEdits();
    deletedDevNote = undefined;
    devStatus('');
    opener.focus({ preventScroll: true });
    if (opener !== devOpen && document.activeElement !== opener)
      document.querySelector('#sidebar-toggle').focus({ preventScroll: true });
  });
  devBoardEdit.addEventListener('click', () => {
    editDevBoard(devBoardForm.hidden);
    devContent.scrollTop = 0;
  });
  devPanel.querySelector('[data-dev-board-cancel]').addEventListener('click', () => {
    editDevBoard(false);
    devBoardEdit.focus();
  });
  devBoardForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const input = devBoardForm.elements.board;
    if (!commitDevBoard(input.value)) {
      devBoardForm.querySelector('[data-dev-board-error]').textContent =
        'Paste a link to a Trello board.';
      input.focus();
      return;
    }
    editDevBoard(false);
    renderDevNotes();
    devBoardEdit.focus();
    devStatus('Trello link saved.');
  });
  draft.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey) || event.isComposing) return;
    event.preventDefault();
    devCapture.requestSubmit();
  });
  devCapture.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!addDevNote(draft.value)) return;
    draft.value = '';
    draft.focus();
    renderDevNotes();
    devContent.scrollTop = 0;
    devStatus('Note added.');
  });
  devInbox.addEventListener('input', (event) => {
    const { devNote: id } = event.target.dataset;
    if (id === undefined) return;
    queueDevNote(id, event.target.value);
  });
  devInbox.addEventListener('focusout', (event) => {
    const { devNote: id } = event.target.dataset;
    if (id === undefined) return;
    if (!event.target.value.trim())
      event.target.value = state.dev?.notes.find((item) => item.id === id)?.text ?? '';
    saveInlineEdits();
  });
  const noteFor = (element) =>
    state.dev?.notes.find(
      (note) => note.id === element.closest('[data-dev-entry]')?.dataset.devEntry,
    );
  devInbox.addEventListener('click', (event) => {
    if (event.target.closest('[data-dev-page-link]')) {
      if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) devPanel.close();
      return;
    }
    const button = event.target.closest('[data-dev-toggle], [data-dev-remove]');
    if (!button) return;
    const note = noteFor(button);
    if (!note) return;
    const deleteNote = button.hasAttribute('data-dev-remove');
    const { reopen } = changeDevNote(note.id, deleteNote);
    draft.focus({
      preventScroll: true,
    });
    renderDevNotes();
    if (!deleteNote && reopen) {
      noteRow(note.id)?.querySelector('[data-dev-toggle]').focus();
    } else if (!deleteNote) {
      (devList.querySelector('[data-dev-toggle]') ?? devHistory.querySelector('summary')).focus({
        preventScroll: true,
      });
    }
    devStatus(deleteNote ? 'Note deleted.' : reopen ? 'Note reopened.' : 'Moved to Done.');
  });
  devUndo.addEventListener('click', () => {
    if (!deletedDevNote) return;
    const note = restoreDevNote();
    if (!note) {
      devStatus('Original note location unavailable.');
      draft.focus({
        preventScroll: true,
      });
      return;
    }
    renderDevNotes();
    if (note.doneDate) devHistory.open = true;
    (noteRow(note.id)?.querySelector('[data-dev-note]') ?? draft).focus({
      preventScroll: true,
    });
    devStatus('Note restored.');
  });
}

// Shared transactions: both renderers use the same workspace, queue and undo slot.
/** @type {typeof import('../compat/runtime-contracts').commitDevBoard} */
export function commitDevBoard(value) {
  const text = value.trim();
  const board = text ? trelloBoardUrl(text) : '';
  if (board === undefined) return false;
  (state.dev ??= {
    board: '',
    notes: [],
  }).board = board;
  save();
  return true;
}
/** @type {typeof import('../compat/runtime-contracts').addDevNote} */
export function addDevNote(value) {
  const text = value.trim();
  if (!text) return;
  const note = {
    id: uid(),
    text,
    date: day(),
  };
  (state.dev ??= {
    board: '',
    notes: [],
  }).notes.unshift(note);
  save();
  return note.id;
}
/** @type {typeof import('../compat/runtime-contracts').queueDevNote} */
export function queueDevNote(id, value) {
  const text = value.trim();
  if (!text) return;
  queueInlineEdit(JSON.stringify(['dev', id]), () => {
    const note = state.dev?.notes.find((item) => item.id === id);
    if (!note) return false;
    note.text = text;
    return true;
  });
}
/** @type {typeof import('../compat/runtime-contracts').devNoteText} */
export function devNoteText(id) {
  return state.dev?.notes.find((item) => item.id === id)?.text ?? '';
}
/** @type {typeof import('../compat/runtime-contracts').changeDevNote} */
export function changeDevNote(id, remove) {
  const note = state.dev?.notes.find((item) => item.id === id);
  if (!note) return null;
  const reopen = Boolean(note.doneDate);
  if (remove) {
    const index = state.dev.notes.indexOf(note);
    deletedDevNote = {
      note,
      index,
      workspace: state.restoreId,
    };
    state.dev.notes.splice(index, 1);
  } else if (reopen) delete note.doneDate;
  else note.doneDate = day();
  save();
  return {
    reopen,
  };
}
/** @type {typeof import('../compat/runtime-contracts').restoreDevNote} */
export function restoreDevNote() {
  if (!deletedDevNote) return null;
  const { note, index, workspace } = deletedDevNote;
  deletedDevNote = undefined;
  const notes = state.restoreId === workspace && state.dev?.notes;
  if (!notes || notes.some((item) => item.id === note.id)) return null;
  notes.splice(index, 0, note);
  save();
  return {
    id: note.id,
    doneDate: note.doneDate,
  };
}
/** @type {typeof import('../compat/runtime-contracts').readDevPanel} */
export function readDevPanel(previous) {
  const pages = devLinkedPages();
  const editing =
    devPanel.querySelector('[data-dev-inbox-notes]')?.contains(document.activeElement) &&
    document.activeElement?.matches('[data-dev-note]');
  const project = (note) => {
    const date = note.doneDate ?? note.date;
    const page = canonicalPeopleHref(note.page ?? '');
    return Object.freeze({
      id: note.id,
      text: note.text,
      date,
      done: Boolean(note.doneDate),
      dateLabel: date === day() ? 'Today' : shortTaskDate(date),
      page,
      pageLabel: pages.get(page) ?? '',
    });
  };
  const notes = state.dev?.notes ?? [];
  return Object.freeze({
    board: state.dev?.board ?? '',
    open:
      editing && previous
        ? previous.open
        : Object.freeze(notes.filter((n) => !n.doneDate).map(project)),
    done:
      editing && previous
        ? previous.done
        : Object.freeze(
            notes
              .filter((n) => n.doneDate)
              .sort((a, b) => b.doneDate.localeCompare(a.doneDate))
              .map(project),
          ),
    undo: Boolean(deletedDevNote),
    feedback: !storageOK || Boolean(deletedDevNote),
    message: storageOK
      ? devMessage
      : 'Browser storage is unavailable. Export a backup to keep this change.',
  });
}
let initialized = false;
export function initializeDevNotesModule() {
  if (initialized) return;
  initialized = true;
  devPanel = document.querySelector('#dev-panel');
  devContent = devPanel.querySelector('[data-dev-content]');
  devBoardForm = devPanel.querySelector('[data-dev-board-form]');
  devBoardEdit = devPanel.querySelector('[data-dev-board-edit]');
  devCapture = devPanel.querySelector('[data-dev-capture]');
  devList = devPanel.querySelector('[data-dev-notes]');
  devInbox = devPanel.querySelector('[data-dev-inbox-notes]');
  devHistory = devPanel.querySelector('[data-dev-history]');
  devDoneList = devPanel.querySelector('[data-dev-done]');
  devUndo = devPanel.querySelector('[data-dev-undo]');
  devMessage = '';
}
