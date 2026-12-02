function validTodaySource(source) {
  return (
    source &&
    ['priorities', 'tasks', 'area-task', 'routine', PERSON_TASK_TYPE, legacyPinboardTask].includes(
      source.type,
    ) &&
    ['id', 'area'].every((key) => typeof source[key] === 'string') &&
    (source.card === undefined || typeof source.card === 'string') &&
    (source.occurrence === undefined || nycValidDate(source.occurrence)) &&
    (source.taskKey === undefined ||
      (typeof source.taskKey === 'string' && Boolean(source.taskKey)))
  );
}

function validTodayPlan(plan) {
  if (!plan || typeof plan.intention !== 'string' || !Array.isArray(plan.priorities)) return false;
  return (
    plan.priorities.every(
      (item) =>
        item &&
        ['id', 'text', 'area'].every((key) => typeof item[key] === 'string') &&
        ['pending', 'done', 'short'].includes(item.status) &&
        (item.source === undefined || validTodaySource(item.source)) &&
        (item.cue === undefined || typeof item.cue === 'string') &&
        (item.short === undefined || typeof item.short === 'string') &&
        (item.carriedFrom === undefined ||
          (item.carriedFrom &&
            nycValidDate(item.carriedFrom.date) &&
            typeof item.carriedFrom.id === 'string' &&
            Boolean(item.carriedFrom.id))) &&
        validTaskNotes(item.notes) &&
        validTaskLinks(item.links) &&
        (item.shortDone === undefined || typeof item.shortDone === 'boolean'),
    ) && new Set(plan.priorities.map((item) => item.id)).size === plan.priorities.length
  );
}

function todayPlan(date = day()) {
  return state.dayHistory?.[date]?.plan;
}

function getTodayPlan(date = day()) {
  return (dailyEntry(date).plan ??= { intention: '', priorities: [] });
}

function resolveTodayTask(source, lists = taskLists(state)) {
  if (!source) return;
  if (source.taskKey) return findUniqueTask(lists, (task) => task.taskKey === source.taskKey);

  const candidates = lists.filter(
    (list) => list.type === source.type && list.areaId === source.area,
  );
  const matchId = (task) => task.id === source.id;
  if (source.card !== undefined) {
    const exact = findUniqueTask(
      candidates.filter((list) => list.cardId === source.card),
      matchId,
    );
    if (exact) return exact;
  }
  return findUniqueTask(candidates, matchId);
}

function findUniqueTask(lists, matches) {
  let found;
  for (const list of lists) {
    for (const task of list.items) {
      if (!matches(task)) continue;
      if (found) return undefined;
      found = { list, task };
    }
  }
  return found;
}

function todayTaskSource(list, task) {
  return {
    type: list.type,
    area: list.areaId,
    card: list.cardId,
    id: task.id,
    ...(task.taskKey ? { taskKey: task.taskKey } : {}),
  };
}

function migrateFocusTaskKeys(data) {
  const priorities = Object.values(data.dayHistory ?? {}).flatMap(
    (entry) => entry.plan?.priorities ?? [],
  );
  const legacy = priorities.filter(({ source }) => source && !source.taskKey);
  if (!legacy.length) return false;
  const lists = taskLists(data);
  let changed = false;
  for (const { source } of legacy) {
    let linked = resolveTodayTask(source, lists);
    // Older Dashboard moves kept the card and task IDs except when a card ID collided.
    if (
      !linked &&
      source.type === 'area-task' &&
      source.area === DASHBOARD_PORTAL_ID &&
      source.card
    ) {
      const moved = lists.filter(
        (list) =>
          list.type === source.type &&
          list.cardId === source.card &&
          list.areaId !== PROFILE_ROUTE &&
          list.areaId !== PINBOARD_ROUTE,
      );
      linked = findUniqueTask(moved, (task) => task.id === source.id);
    }
    if (!linked) continue;
    source.taskKey = linked.task.taskKey ??= uid();
    changed = true;
  }
  return changed;
}

function migrateLegacyFocus(data) {
  const old = data.focus;
  if (!old || !nycValidDate(old.date)) return false;
  const entry = dailyEntry(old.date, data);
  if (!entry.plan) {
    const linked = resolveTodayTask(old.source, taskLists(data));
    const priorStatus = entry.focus?.status ?? old.status;
    const status =
      old.date === day() && linked
        ? linked.task.done
          ? 'done'
          : old.status === 'short'
            ? 'short'
            : 'pending'
        : priorStatus;
    entry.plan = {
      intention: '',
      priorities: [
        {
          id: uid(),
          text: old.text,
          area: linked?.list.name ?? '',
          status,
          cue: old.cue,
          short: old.short,
          shortDone: status === 'short',
          ...(linked ? { source: todayTaskSource(linked.list, linked.task) } : {}),
        },
      ],
    };
  }
  delete data.focus;
  return true;
}

function todayPriorityFor(source, plan = todayPlan()) {
  if (!plan?.priorities.length) return;
  const key =
    source.taskKey ??
    collection(source.type, source.area, source.card)?.find((task) => task.id === source.id)
      ?.taskKey;
  return plan.priorities.find(({ source: saved }) => {
    if (saved?.taskKey) return saved.taskKey === key;
    return (
      saved?.type === source.type &&
      saved.area === source.area &&
      saved.id === source.id &&
      ((saved.card ?? '') === (source.card ?? '') ||
        resolveTodayTask(saved)?.list.cardId === (source.card ?? ''))
    );
  });
}

function addTodayTask(source) {
  const linked = resolveTodayTask(source);
  if (!canAddTodayTask(linked) || todayPriorityFor(source)) return false;
  linkTodayTask(linked.list, linked.task);
  return true;
}

function canAddTodayTask(linked) {
  if (!linked) return false;
  const { task, list } = linked;
  const date = actionDate(list.type, list.areaId, list.cardId);
  return (
    actionOccurs(task, list.type, date) &&
    !actionDone(task, list.type, list.areaId, list.cardId, date)
  );
}

function linkTodayTask(list, task) {
  task.taskKey ??= uid();
  const source = todayTaskSource(list, task);
  if (actionRepeat(task, list.type) !== 'once')
    source.occurrence = actionDate(list.type, list.areaId, list.cardId);
  getTodayPlan().priorities.push({
    id: uid(),
    source,
    text: task.text,
    area: list.name,
    status: 'pending',
  });
}

function removeTodayPriority(id, keyboard = false, date = day()) {
  if (
    removeListItem(() => todayPlan(date)?.priorities, id, 'Focus item', {
      removed: 'Removed from Today’s Focus.',
      restored: 'Restored to Today’s Focus.',
    }) &&
    keyboard
  )
    document.querySelector('#toast-undo').focus({ preventScroll: true });
}

function toggleTodayTask(source) {
  const selected = todayPriorityFor(source);
  if (selected) todayPlan().priorities = todayPlan().priorities.filter((item) => item !== selected);
  else if (!addTodayTask(source)) return;
  save();
  render();
  if (storageOK) toast(selected ? 'Removed from Today’s Focus.' : 'Added to Today’s Focus.');
  const action = [...document.querySelectorAll('[data-focus-task]')].find(
    ({ dataset }) =>
      dataset.focusTask === source.type &&
      dataset.area === source.area &&
      dataset.card === source.card &&
      dataset.id === source.id,
  );
  const priority = selected ? undefined : todayPriorityFor(source);
  const focusTask =
    action ??
    [...document.querySelectorAll('[data-today-priority]')].find(
      (input) => input.dataset.todayPriority === priority?.id,
    );
  focusTask?.focus({ preventScroll: true });
}

function todayTaskAction(item, type, area, card) {
  if (!actionOccurs(item, type, actionDate(type, area, card))) return '';
  const selected = Boolean(todayPriorityFor({ type, area, card, id: item.id }));
  if (actionDone(item, type, area, card) && !selected) return '';
  const hint = selected ? 'Remove from Today’s Focus' : 'Add to Today’s Focus';
  return `<button type="button" class="portal-icon-button focus-pick-compact" data-focus-task="${type}"
    data-area="${esc(area)}" data-card="${esc(card)}" data-id="${esc(item.id)}"
    aria-label="Focus for today: ${esc(item.text)}" title="${hint}" aria-pressed="${selected}">
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="10" cy="10" r="2.5" fill="currentColor"/></svg>
  </button>`;
}

function priorityStatus(priority, linked) {
  if (!linked) return priority.status;
  const { task, list } = linked;
  if (actionDone(task, list.type, list.areaId, list.cardId, priority.source?.occurrence))
    return 'done';
  return priority.shortDone ? 'short' : 'pending';
}

function snapshotTodayTask(task, type, area, card, completedDate) {
  const today = day();
  const source = { type, area, card, id: task.id, taskKey: task.taskKey };
  const linked = { task, list: { type, areaId: area, cardId: card } };
  const priority = todayPriorityFor(source, todayPlan(today) ?? null);
  if (priority) {
    if (!completedDate) {
      if (actionRepeat(task, type) === 'once') delete priority.source.occurrence;
      else priority.source.occurrence ??= actionDate(type, area, card);
    }
    priority.text = task.text;
    if (
      !completedDate ||
      !priority.source.occurrence ||
      priority.source.occurrence === completedDate
    ) {
      priority.status = priorityStatus(priority, linked);
    }
  }
  // An overnight routine can still belong to yesterday after the calendar rolls over.
  if (completedDate && completedDate !== today) {
    const previous = todayPriorityFor(source, todayPlan(completedDate) ?? null);
    if (previous?.source.occurrence === completedDate)
      previous.status = priorityStatus(previous, linked);
  }
}

function setTodayPriority(id, done, shortVersion = false) {
  const priority = todayPlan()?.priorities.find((item) => item.id === id);
  if (!priority) return false;
  const linked = resolveTodayTask(priority.source);
  if (shortVersion) {
    priority.shortDone = !priority.shortDone;
    priority.status = priorityStatus(
      { ...priority, status: priority.shortDone ? 'short' : 'pending' },
      linked,
    );
  } else if (linked) {
    const { list, task } = linked;
    if (!setTaskDone(list.type, list.areaId, list.cardId, task, done, priority.source?.occurrence))
      return false;
  } else if (!priority.source) {
    priority.status = done ? 'done' : 'pending';
    if (!done) priority.shortDone = false;
  } else return false;
  return true;
}

function editStandalonePriority(id) {
  const priority = todayPlan()?.priorities.find((item) => item.id === id);
  if (!priority || resolveTodayTask(priority.source)) return;
  const originalNotes = priority.notes ?? '';
  const editor = portalEditor(
    'Edit task',
    `${field('Task', 'taskText', priority.text)}${taskNotesField(priority)}${taskLinksField(priority)}`,
    (fields) => {
      const current = todayPlan()?.priorities.find((item) => item.id === id);
      const text = fields.taskText.value.trim();
      if (!current || !text || resolveTodayTask(current.source)) return false;
      const links = readTaskLinks(editor);
      if (!links) return false;
      current.text = text;
      if (links.length) current.links = links;
      else delete current.links;
      if (fields.taskNotes.value !== originalNotes)
        updateTaskNotes(current, fields.taskNotes.value);
    },
  );
  bindTaskLinksField(editor);
}

function focusPanel() {
  const date = day();
  const plan = todayPlan(date);
  const lists = taskLists(state);
  const priorities = plan?.priorities ?? [];
  const intention = plan?.intention ?? '';
  return `<section class="panel focus-panel" ${cardGridItemAttributes('dashboard:focus', 'left')} aria-labelledby="focus-title">
    ${cardGridGripMarkup()}
    <div class="panel-head portal-card-head"><h2 id="focus-title">Today’s focus</h2></div>
    <div class="focus-intention">
      <textarea class="focus-intention-input inline-text-edit" data-today-intention="${date}" rows="1" maxlength="1000"
        aria-label="Today’s intention" placeholder="Set an intention…">
${esc(intention)}</textarea>
    </div>
    ${
      priorities.length
        ? `<ul class="focus-priorities" data-reorder-group data-reorder-today>
      ${priorities
        .map((priority) => {
          const linked = resolveTodayTask(priority.source, lists);
          const text = linked?.task.text ?? priority.text;
          const status = priorityStatus(priority, linked);
          const missing = priority.source && !linked;
          const unavailable =
            linked &&
            !actionOccurs(
              linked.task,
              linked.list.type,
              priority.source?.occurrence ??
                actionDate(linked.list.type, linked.list.areaId, linked.list.cardId),
            );
          const type = linked?.list.type;
          const inline = usesInlineTaskEdit(type);
          const attributes = linked
            ? taskRowAttributes(
                linked.list.type,
                linked.list.areaId,
                linked.list.cardId,
                linked.task.id,
              )
            : taskRowAttributes('focus', '', '', priority.id);
          return `<li class="focus-priority${status === 'done' ? ' focus-priority-done' : ''}" data-reorder-item="${esc(priority.id)}" ${attributes}${inline ? ' data-inline-task-row' : ''}>
          <input type="checkbox" data-today-priority="${esc(priority.id)}" aria-label="Complete ${esc(text)}"
            ${status === 'done' ? 'checked' : ''} ${missing || unavailable ? 'disabled' : ''}>
          <div class="task-row-copy focus-priority-copy">
            ${taskRowText(linked?.task ?? priority, inline, type, true)}
            ${
              type === 'routine'
                ? routineReadingMarkup(
                    linked.task,
                    linked.list.areaId,
                    linked.list.cardId,
                    priority.source?.occurrence ??
                      actionDate(type, linked.list.areaId, linked.list.cardId),
                  )
                : ''
            }
            ${
              linked
                ? `<div class="task-row-meta">
              ${linked.list.href ? `<a href="${esc(linked.list.href)}">${esc(linked.list.name)}</a>` : ''}
              ${actionTiming(linked.task, linked.list.type, date)}
              ${musicTaskButton(linked.task)}
            </div>`
                : ''
            }
            ${missing ? '<small>Original task unavailable</small>' : ''}
            ${unavailable ? '<small>Scheduled for another day</small>' : ''}
            ${priority.cue ? `<small>${esc(priority.cue)}</small>` : ''}
            ${
              priority.short
                ? `<details><summary>${status === 'short' ? 'Short version done' : 'Short version'}</summary>
              <small>${esc(priority.short)}</small>
              ${status !== 'done' ? `<button type="button" class="text-button" data-today-short="${esc(priority.id)}">${priority.shortDone ? 'Reopen short version' : 'Mark short version done'}</button>` : ''}
            </details>`
                : ''
            }
          </div>
          <div class="focus-task-actions">
            ${inline ? taskRowDetailsButton(text, type) : ''}
            <button type="button" class="portal-icon-button row-remove" data-remove-today="${esc(priority.id)}"
              aria-label="Remove from Today’s Focus: ${esc(text)}"></button>
          </div>
        </li>`;
        })
        .join('')}
    </ul>`
        : ''
    }
    <button type="button" id="today-add-task" class="text-button focus-add" data-edit="today-task">+ Add task</button>
  </section>`;
}

function chooseTodayTask(query = '') {
  const choices = taskLists(state)
    .flatMap((list) =>
      list.items
        .filter((task) => canAddTodayTask({ task, list }))
        .map((task) => ({
          source: todayTaskSource(list, task),
          text: task.text,
          area: list.name,
        })),
    )
    .filter((option) => !todayPriorityFor(option.source));
  const editor = portalEditor(
    'Add to Today’s Focus',
    `
    <label>Find a task<input type="search" name="todayTaskSearch" value="${esc(query)}" maxlength="250" autocomplete="off"></label>
    <div class="focus-choices">
      ${choices
        .map(
          (
            { text, area },
            index,
          ) => `<button type="submit" class="focus-choice" data-today-choice="${index}"
        data-search="${esc((text + ' ' + area).toLowerCase())}"><span>${esc(text)}</span><small>${esc(area)}</small></button>`,
        )
        .join('')}
    </div>
    <p data-today-empty class="empty" role="status"${choices.length ? ' hidden' : ''}>${choices.length ? 'No matching tasks.' : 'No open tasks to add.'}</p>`,
    (_, submitter) => {
      const option =
        submitter?.dataset.todayChoice !== undefined && !submitter.hidden
          ? submitter
          : editor.querySelector('[data-today-choice]:not([hidden])');
      return option ? addTodayTask(choices[Number(option.dataset.todayChoice)].source) : false;
    },
    'Add task',
    {
      secondaryAction:
        '<button type="button" class="text-button" data-create-focus-task>New task</button>',
    },
  );
  const search = editor.querySelector('[name="todayTaskSearch"]');
  const filter = () => {
    const query = search.value.trim().toLowerCase();
    let visible = false;
    for (const option of editor.querySelectorAll('[data-today-choice]')) {
      option.hidden = !option.dataset.search.includes(query);
      visible ||= !option.hidden;
    }
    editor.querySelector('[data-today-empty]').hidden = visible;
  };
  search.addEventListener('input', filter);
  if (query) filter();
  dialog
    .querySelector('[data-create-focus-task]')
    .addEventListener('click', () => createTodayTask(search.value.trim()));
}

function createTodayTask(draft = '') {
  const listKey = (list) => JSON.stringify([list.type, list.areaId, list.cardId]);
  const dashboard = (list) => list.areaId === DASHBOARD_PORTAL_ID;
  const lists = taskLists(state).filter((list) => list.cardId);
  const destinations = [...lists.filter(dashboard), ...lists.filter((list) => !dashboard(list))];
  const options = destinations
    .map((list) => {
      const owner = dashboard(list) ? 'Dashboard' : list.name;
      const label = `${owner} · ${list.cardName}`;
      return `<option value="${esc(listKey(list))}">${esc(label)}</option>`;
    })
    .join('');
  portalEditor(
    'New task in Focus',
    `
    ${field('Task', 'taskText', draft)}
    <label>Save to<select name="taskList">
      ${lists.some(dashboard) ? '' : '<option value="">Dashboard · Tasks</option>'}
      ${options}
    </select></label>`,
    (fields) => {
      const text = fields.taskText.value.trim();
      if (!text || text.length > 250) return false;
      const selection = fields.taskList.value;
      const current = taskLists(state);
      let list = selection
        ? current.find((item) => listKey(item) === selection)
        : current.find(dashboard);
      if (!list && selection) {
        toast('That task list is unavailable. Choose another list.');
        createTodayTask(text);
        return false;
      }
      if (!list) {
        const card = makePortalCard('tasks', 'Tasks');
        state.dashboard.cards.push(card);
        list = {
          type: 'area-task',
          areaId: DASHBOARD_PORTAL_ID,
          cardId: card.id,
          name: portalCardLabel(card),
          items: card.items,
        };
      }
      linkTodayTask(list, appendTask(list.items, text));
    },
    'Create task',
    {
      secondaryAction:
        '<button type="button" class="text-button" data-return-focus-picker>Back to tasks</button>',
    },
  );
  dialog
    .querySelector('[data-return-focus-picker]')
    .addEventListener('click', () => chooseTodayTask(draft));
}

function moveTodayPriority(sourceId, targetId) {
  const plan = todayPlan();
  if (!plan) return;
  const ordered = reorderEntries(plan.priorities, sourceId, targetId);
  if (ordered === plan.priorities) return;
  plan.priorities = ordered;
  save();
  render();
  const index = ordered.findIndex((item) => item.id === sourceId);
  document.querySelector('#list-order-status').textContent =
    `${ordered[index].text} moved to position ${index + 1} of ${ordered.length}`;
}

document.addEventListener('input', (event) => {
  const input = event.target;
  const date = input.dataset.todayIntention;
  if (!date) return;
  const { value } = input;
  queueInlineEdit(`intention:${date}`, () => {
    getTodayPlan(date).intention = value;
    return true;
  });
});

document.addEventListener('focusout', (event) => {
  if (event.target.dataset.todayIntention) saveInlineEdits();
});

document.addEventListener('keydown', (event) => {
  const input = event.target;
  if (!input.dataset.todayIntention || event.isComposing) return;
  if (event.key !== 'Escape' && !(event.key === 'Enter' && (event.metaKey || event.ctrlKey)))
    return;
  event.preventDefault();
  input.blur();
});

function renderTodayPlanHistory(plan, date) {
  if (!plan?.priorities.length) return '';
  const isToday = date === day();
  const lists = taskLists(state);
  return `<section class="history-plan"><h3>Focus priorities</h3>
    <ul class="history-actions">${plan.priorities
      .map((priority) => {
        const linked = resolveTodayTask(priority.source, lists);
        const status = priorityStatus(priority, isToday && linked);
        const text = esc((isToday ? linked?.task.text : undefined) ?? priority.text);
        return `<li>${
          linked
            ? `<button type="button" class="history-task-link" data-history-task="${esc(priority.id)}"
        aria-label="Open task: ${text}">${text}</button>`
            : `<span>${text}</span>`
        }
        ${renderHistoryStatus(status)}</li>`;
      })
      .join('')}</ul>
  </section>`;
}
