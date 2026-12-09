import { routeHref } from '../app/navigation';
import {
  actionDone,
  actionDate,
  actionRepeat,
  actionOccurs,
  actionTiming,
} from './action-schedule.js';
import {
  taskDetailsAttributes,
  usesInlineTaskEdit,
  taskDueDate,
  taskRowAttributes,
  taskRowText,
  taskRowDetailsButton,
} from './task-dates.js';
import { routineDate } from './dashboard.js';
import { musicTaskButton } from './music.js';
import { routineReadingMarkup } from './spanish-reading.js';
import { todayTaskAction } from './today-plan.js';
import { linkVisualMarkup } from './link-visuals.js';
import { state } from './app.js';
import { esc } from './html.js';

export function checked(id, date) {
  return (state.completions[date] ?? []).includes(id);
}
export function draggableTaskRows(
  items,
  type,
  area,
  isDone,
  card = '',
  completed,
  transferable = false,
) {
  return `<div class="action-rows" data-reorder-group data-reorder-list="${type}" data-reorder-area="${esc(area)}" data-reorder-card="${esc(card)}"${completed === undefined ? '' : ` data-task-done-group="${completed}"`}${transferable ? ' data-reorder-task-transfer' : ''}>
    ${items.map((item) => row(item, isDone(item), type, area, card)).join('')}
  </div>`;
}
export function taskCardGroups(items, type, area, card) {
  return {
    active: items.filter((item) => !actionDone(item, type, area, card)),
    completed: items.filter((item) => actionDone(item, type, area, card)),
  };
}
export function taskCardRows(items, type, area, card, transferable = false) {
  const { active, completed } = taskCardGroups(items, type, area, card);
  const key = JSON.stringify(['completed', type, area, card]);
  return `${active.length ? draggableTaskRows(active, type, area, () => false, card, false, transferable) : ''}
    ${
      completed.length
        ? `<details class="completed-tasks" ${taskDetailsAttributes(key)}>
      <summary>Completed (${completed.length})</summary>
      ${draggableTaskRows(completed, type, area, () => true, card, true, transferable)}
    </details>`
        : ''
    }`;
}
export function routineRows(portalId, cardId, steps, emptyMessage = '') {
  if (!steps.length) return emptyMessage ? `<p class="empty">${esc(emptyMessage)}</p>` : '';
  const date = routineDate(portalId, cardId);
  return draggableTaskRows(
    steps,
    'routine',
    portalId,
    (item) => actionDone(item, 'routine', portalId, cardId, date),
    cardId,
  );
}
export function row(item, done, type, area = '', card = '', upcoming) {
  const attributes = `data-area="${esc(area)}" data-card="${esc(card)}" data-id="${esc(item.id)}"`;
  const actionToday = actionDate(type, area, card, upcoming?.now);
  const occurrence = upcoming?.date ?? actionToday;
  const repeats = actionRepeat(item, type) !== 'once';
  const available =
    upcoming && repeats ? occurrence === actionToday : actionOccurs(item, type, occurrence);
  const inline = upcoming || usesInlineTaskEdit(type);
  const displayToday =
    type === 'routine' && repeats && occurrence === actionToday ? actionToday : upcoming?.today;
  const timing = upcoming
    ? taskDueDate(
        {
          dueDate: occurrence,
        },
        displayToday,
      )
    : actionTiming(item, type);
  const dateButton = !upcoming && inline && item.dueDate && !repeats;
  const music = musicTaskButton(item);
  const source = upcoming
    ? upcoming.href
      ? `<a href="${esc(routeHref(upcoming.href))}">${esc(upcoming.name)}</a>`
      : `<span>${esc(upcoming.name)}</span>`
    : '';
  const tag = upcoming ? 'li' : 'div';
  return `<${tag} data-action-row-view="${esc(JSON.stringify(upcoming ?? null))}" class="row ${done ? 'done' : ''}"${upcoming ? '' : ` data-reorder-item="${esc(item.id)}"`} ${taskRowAttributes(type, area, card, item.id)}${inline ? ' data-inline-task-row' : ''}>
    ${
      upcoming && !available
        ? ''
        : `<input aria-label="Complete ${esc(item.text)}"${upcoming ? '' : ` id="c-${esc(item.id)}"`} type="checkbox"
      data-toggle="${type}" ${attributes}${repeats ? ` data-action-date="${occurrence}"` : ''}${done ? ' checked' : ''}${available ? '' : ' disabled title="Scheduled for another day"'}>`
    }
    <div class="task-row-copy">${taskRowText(item, inline, type, Boolean(upcoming))}
      ${type === 'routine' && (!upcoming || available) ? routineReadingMarkup(item, area, card, occurrence) : ''}
      ${
        source || timing || music
          ? `<div class="task-row-meta">${source}${
              dateButton
                ? `<button type="button" class="task-date-trigger"
        data-task-date-trigger aria-haspopup="dialog" aria-expanded="false" title="Change due date">${timing}</button>`
                : timing
            }${music}</div>`
          : ''
      }</div>
    <div class="task-row-actions">
      ${available || !upcoming ? todayTaskAction(item, type, area, card) : ''}
      ${taskRowDetailsButton(item.text, type)}
    </div>
  </${tag}>`;
}
export function addForm(type, placeholder, area = '', card = '') {
  return `<form class="add" autocomplete="off" data-add="${type}" data-area="${esc(area)}" data-card="${esc(card)}">
    <input class="inline-text-edit" name="text" aria-label="${esc(placeholder)}" placeholder="${esc(placeholder)}" maxlength="250" required>
    <button type="submit" aria-label="Add item" hidden>+</button>
  </form>`;
}
export function quickLaunchRows(area, items, card, layout) {
  if (!items.length) return '';
  const links = items
    .map((link) => {
      const url = new URL(link.url);
      const obsidian = url.protocol === 'obsidian:';
      return `<div class="resource link-row" data-reorder-item="${esc(link.id)}">
      <a class="link-row-target" draggable="false" href="${esc(link.url)}"${obsidian ? '' : ' target="_blank" rel="noopener noreferrer"'}>
        ${linkVisualMarkup(link.visual, link.url, link.name)}
        <span class="link-visual-text">${esc(link.name)}<small>${obsidian ? 'Obsidian' : esc(url.hostname)}</small></span>
      </a>
      <button type="button" class="portal-icon-button item-edit-button" aria-label="Edit ${esc(link.name)}" data-edit="link"
        data-card="${esc(card)}" data-id="${esc(link.id)}" aria-haspopup="dialog"><span aria-hidden="true">✎</span></button>
    </div>`;
    })
    .join('');
  return `<div class="links link-visual-list${layout === 'grid' ? ' link-visual-grid' : ''}" data-reorder-group${layout === 'grid' ? ' data-reorder-layout="grid"' : ''} data-reorder-list="link" data-reorder-area="${esc(area)}" data-reorder-card="${esc(card)}">
    ${links}
  </div>`;
}
