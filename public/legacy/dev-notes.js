const devPanel = document.querySelector('#dev-panel');
const devContent = devPanel.querySelector('[data-dev-content]');
const devBoardForm = devPanel.querySelector('[data-dev-board-form]');
const devBoardEdit = devPanel.querySelector('[data-dev-board-edit]');
const devCapture = devPanel.querySelector('[data-dev-capture]');
const devList = devPanel.querySelector('[data-dev-notes]');
const devInbox = devPanel.querySelector('[data-dev-inbox-notes]');
const devHistory = devPanel.querySelector('[data-dev-history]');
const devDoneList = devPanel.querySelector('[data-dev-done]');
const devUndo = devPanel.querySelector('[data-dev-undo]');
let deletedDevNote;

function trelloBoardUrl(value) {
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

function validDevNotes(dev) {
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

function devLinkedPages() {
  const pages = new Map([
    ['#home', 'Dashboard'],
    [PINBOARD_ROUTE, 'Pinboard'],
    [NYC_ROUTE, 'Around NYC'],
  ]);
  for (const area of state.areas) {
    pages.set(portalTabURL(area.id), area.name);
    for (const tab of area.tabs ?? [])
      pages.set(portalTabURL(area.id, tab.id), `${area.name} · ${tab.title}`);
    for (const card of area.cards) {
      if (card.legacyRoutineId)
        pages.set(dailyRoutineURL(card.legacyRoutineId), portalCardLabel(card));
    }
  }
  const relationships = relationshipsArea();
  if (relationships) {
    pages.set(peopleDirectoryURL, `${relationships.name} · People`);
    for (const person of relationships.people ?? [])
      pages.set(personURL(person.id), `${relationships.name} · ${person.name}`);
  }
  return pages;
}

function renderDevNote(note, pages) {
  const date = note.doneDate ?? note.date;
  const page = pages.get(note.page);
  return `<li class="dev-note" data-dev-entry="${esc(note.id)}">
    <button type="button" class="dev-note-check" data-dev-toggle aria-label="${note.doneDate ? 'Reopen note' : 'Mark note done'}"
      title="${note.doneDate ? 'Reopen note' : 'Mark done'}"><span aria-hidden="true">✓</span></button>
    <div class="dev-note-body">
      <textarea rows="1" maxlength="3000" data-dev-note="${esc(note.id)}" aria-label="Edit Dev note">${esc(note.text)}</textarea>
      <div class="dev-note-meta">
        <time datetime="${date}">${date === day() ? 'Today' : shortTaskDate(date)}</time>
        ${
          page
            ? `<a class="dev-note-page" href="${esc(note.page)}" data-dev-page-link>${esc(page)} <span aria-hidden="true">›</span></a>`
            : note.page
              ? '<span>Page unavailable</span>'
              : ''
        }
        <button type="button" class="portal-icon-button dev-note-delete" data-dev-remove aria-label="Delete note" title="Delete note"><span aria-hidden="true">×</span></button>
      </div>
    </div>
  </li>`;
}

function editDevBoard(open) {
  devBoardForm.hidden = !open;
  devBoardEdit.setAttribute('aria-expanded', String(open));
  if (open) {
    devBoardForm.elements.board.value = state.dev?.board ?? '';
    devBoardForm.querySelector('[data-dev-board-error]').textContent = '';
    devBoardForm.elements.board.focus();
  }
}

function renderDevNotes() {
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

function devStatus(message) {
  devUndo.hidden = !deletedDevNote;
  devPanel
    .querySelector('[data-dev-feedback]')
    .classList.toggle('visually-hidden', storageOK && !deletedDevNote);
  devPanel.querySelector('[data-dev-status]').textContent = storageOK
    ? message
    : 'Browser storage is unavailable. Export a backup to keep this change.';
}

function initializeDevNotes() {
  const devOpen = document.querySelector('#dev-open');
  const draft = devCapture.elements.note;
  const noteRow = (id) =>
    [...devInbox.querySelectorAll('[data-dev-entry]')].find((row) => row.dataset.devEntry === id);
  devOpen.addEventListener('click', () => {
    if (devPanel.open) return;
    editDevBoard(false);
    renderDevNotes();
    devPanel.showModal();
    devContent.scrollTop = 0;
  });
  devPanel.querySelector('[data-sandbox-nav]').addEventListener('click', () => devPanel.close());
  devPanel.addEventListener('close', () => {
    saveInlineEdits();
    deletedDevNote = undefined;
    devStatus('');
    devOpen.focus();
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
    const value = input.value.trim();
    const board = value ? trelloBoardUrl(value) : '';
    if (board === undefined) {
      devBoardForm.querySelector('[data-dev-board-error]').textContent =
        'Paste a link to a Trello board.';
      input.focus();
      return;
    }
    (state.dev ??= { board: '', notes: [] }).board = board;
    save();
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
    const text = draft.value.trim();
    if (!text) return;
    const note = { id: uid(), text, date: day() };
    (state.dev ??= { board: '', notes: [] }).notes.unshift(note);
    save();
    draft.value = '';
    draft.focus();
    renderDevNotes();
    devContent.scrollTop = 0;
    devStatus('Note added.');
  });
  devInbox.addEventListener('input', (event) => {
    const { devNote: id } = event.target.dataset;
    if (id === undefined) return;
    const text = event.target.value.trim();
    if (!text) return;
    queueInlineEdit(JSON.stringify(['dev', id]), () => {
      const note = state.dev?.notes.find((item) => item.id === id);
      if (!note) return false;
      note.text = text;
      return true;
    });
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
    const reopen = Boolean(note.doneDate);
    if (deleteNote) {
      const index = state.dev.notes.indexOf(note);
      deletedDevNote = { note, index, workspace: state.restoreId };
      state.dev.notes.splice(index, 1);
    } else if (reopen) delete note.doneDate;
    else note.doneDate = day();
    save();
    draft.focus({ preventScroll: true });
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
    const { note, index, workspace } = deletedDevNote;
    deletedDevNote = undefined;
    const notes = state.restoreId === workspace && state.dev?.notes;
    if (!notes || notes.some((item) => item.id === note.id)) {
      devStatus('Original note location unavailable.');
      draft.focus({ preventScroll: true });
      return;
    }
    notes.splice(index, 0, note);
    save();
    renderDevNotes();
    if (note.doneDate) devHistory.open = true;
    (noteRow(note.id)?.querySelector('[data-dev-note]') ?? draft).focus({ preventScroll: true });
    devStatus('Note restored.');
  });
}
