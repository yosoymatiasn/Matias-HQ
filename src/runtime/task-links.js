import { esc, safeURL, uid } from './app.js';
import { safePortalLink } from './obsidian-references.js';
import { makePortalCard, portalCardItems } from './portal-cards.js';
import { taskLists } from './task-dates.js';
export function validTaskLinks(links) {
  return (
    links === undefined ||
    (Array.isArray(links) &&
      links.every(
        (link) =>
          typeof link?.name === 'string' &&
          Boolean(link.name.trim()) &&
          typeof link.url === 'string' &&
          safePortalLink(link.url),
      ))
  );
}
export function taskLinksMarkup(item) {
  if (!item?.links?.length) return '';
  return `<div class="task-links">${item.links
    .map(
      (link) => `<a href="${esc(link.url)}" draggable="false" data-no-reorder
    ${new URL(link.url).protocol === 'obsidian:' ? '' : 'target="_blank" rel="noopener noreferrer"'}>${esc(link.name)} <span aria-hidden="true">↗</span></a>`,
    )
    .join('')}</div>`;
}
export function taskLinkFields(link) {
  return `<div class="task-link-fields" data-task-link>
    <label>Label<input data-task-link-name value="${esc(link?.name)}" maxlength="250" placeholder="e.g. Transcript"></label>
    <label>Address<input data-task-link-url value="${esc(link?.url)}" inputmode="url" placeholder="https://…"></label>
    <button type="button" class="portal-icon-button" data-remove-task-link aria-label="Remove link">×</button>
  </div>`;
}
export function taskLinksField(item) {
  return `<fieldset class="task-links-editor">
    <legend>Links</legend>
    <div data-task-link-rows>${(item.links ?? []).map(taskLinkFields).join('')}</div>
    <button class="text-button" type="button" data-add-task-link>+ Add link</button>
    <p class="quiet-message task-links-error" data-task-links-error role="alert"></p>
  </fieldset>`;
}
export function bindTaskLinksField(editor) {
  const rows = editor.querySelector('[data-task-link-rows]');
  const add = editor.querySelector('[data-add-task-link]');
  add.addEventListener('click', () => {
    rows.insertAdjacentHTML('beforeend', taskLinkFields());
    rows.lastElementChild.querySelector('[data-task-link-name]').focus();
  });
  rows.addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove-task-link]');
    if (!button) return;
    const row = button.closest('[data-task-link]');
    const next = row.nextElementSibling ?? row.previousElementSibling;
    row.remove();
    (next?.querySelector('[data-task-link-name]') ?? add).focus();
  });
}
export function readTaskLinks(editor) {
  const links = [];
  const error = editor.querySelector('[data-task-links-error]');
  error.textContent = '';
  for (const row of editor.querySelectorAll('[data-task-link]')) {
    const label = row.querySelector('[data-task-link-name]');
    const address = row.querySelector('[data-task-link-url]');
    const name = label.value.trim();
    const url = address.value.trim();
    if (!name && !url) continue;
    if (!name || !safePortalLink(url)) {
      error.textContent = 'Enter a label and a web or Obsidian address for each link.';
      const disclosure = row.closest('details');
      if (disclosure) disclosure.open = true;
      (name ? address : label).focus();
      return;
    }
    links.push({
      name,
      url,
    });
  }
  return links;
}

// Keep accepting the saved shape from backups made before task links.
export function validLegacyShortcuts(shortcuts) {
  if (shortcuts === undefined) return true;
  if (!Array.isArray(shortcuts)) return false;
  const ids = new Set();
  for (const item of shortcuts) {
    if (
      !item ||
      !['id', 'name', 'key', 'url', 'companionName', 'companionUrl'].every(
        (key) => typeof item[key] === 'string',
      ) ||
      !item.id ||
      !item.name.trim() ||
      !safeURL(item.url) ||
      (item.companionUrl && !safeURL(item.companionUrl)) ||
      ids.has(item.id)
    )
      return false;
    ids.add(item.id);
  }
  return true;
}
export function initializeMorningPages(data) {
  if (data.morningPagesAdded) return false;
  const morning = data.areas.find((area) => area.id === 'morning');
  const card = morning?.cards.find((item) => item.type === 'routine');
  if (card) {
    const items = portalCardItems(morning, card);
    const existing = items.find((item) => /^morning pages$/i.test(item.text.trim()));
    const step = existing ?? {
      id: 'morning-pages-step',
      text: 'Morning Pages',
    };
    if (!step.shortcutId && !step.links?.length) {
      const shortcut = data.shortcuts?.find(
        (item) => item.id === 'morning-pages' || /^morning pages$/i.test(item.name.trim()),
      );
      if (shortcut) step.shortcutId = shortcut.id;
      else
        step.links = [
          {
            name: 'Start writing',
            url: 'https://notepad.js.org/',
          },
        ];
    }
    if (!existing) items.unshift(step);
  }
  data.morningPagesAdded = true;
  return true;
}
export function migrateTaskShortcuts(data) {
  const shortcuts = new Map((data.shortcuts ?? []).map((item) => [item.id, item]));
  const assigned = new Set();
  let changed = data.shortcuts !== undefined;
  const linksFor = (shortcut, label = shortcut.name) => [
    {
      name: label,
      url: shortcut.url,
    },
    ...(shortcut.companionUrl
      ? [
          {
            name: shortcut.companionName.trim() || `${shortcut.name} companion`,
            url: shortcut.companionUrl,
          },
        ]
      : []),
  ];
  for (const list of taskLists(data)) {
    if (list.type !== 'routine') continue;
    for (const step of list.items) {
      if (step.shortcutId === undefined) continue;
      const shortcut = shortcuts.get(step.shortcutId);
      if (shortcut) {
        assigned.add(shortcut.id);
        const links = (step.links ??= []);
        for (const link of linksFor(
          shortcut,
          /^morning pages$/i.test(step.text.trim()) ? 'Start writing' : shortcut.name,
        )) {
          if (!links.some((item) => item.url === link.url)) links.push(link);
        }
      }
      delete step.shortcutId;
      changed = true;
    }
  }
  const unassigned = [...shortcuts.values()]
    .filter((item) => !assigned.has(item.id))
    .flatMap((item) => linksFor(item));
  if (unassigned.length) {
    const links = unassigned.map((link) => ({
      id: uid(),
      ...link,
    }));
    data.dashboard.cards.push(makePortalCard('links', 'Saved links', links));
  }
  delete data.shortcuts;
  return changed;
}
let initialized = false;
export function initializeTaskLinksModule() {
  if (initialized) return;
  initialized = true;
}
