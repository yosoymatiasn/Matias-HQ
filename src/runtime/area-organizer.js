import { comparisonRenderers } from '../compat/rendering-mode';
import { dismissSidebarDrawer, state } from './app.js';
import { esc } from './html.js';
import { uid } from '../domain/id';
import { isPeopleDirectoryStore } from '../domain/people-routes';
import { showAreaOrganizerError } from './area-organizer-view.js';
import { portalEditor } from './portal-cards.js';
import { bindReordering } from './reorder.js';
export function sidebarAreaSections() {
  const areas = state.areas.filter((area) => !isPeopleDirectoryStore(area));
  const groups = state.areaGroups.map((group) => ({
    ...group,
    areas: areas.filter((area) => area.groupId === group.id),
  }));
  return [
    ...groups,
    {
      id: '',
      areas: areas.filter((area) => !groups.some((group) => group.id === area.groupId)),
    },
  ];
}
export function areaGroupOptions(groups, selected = '') {
  const option = (id, name) =>
    `<option value="${esc(id)}"${id === selected ? ' selected' : ''}>${esc(name)}</option>`;
  return (
    option('', 'No group') +
    groups.map((group) => option(group.id, group.name.trim() || 'New group')).join('')
  );
}
export function areaArrangement() {
  return JSON.stringify([
    state.areaGroups.map(({ id, name }) => [id, name]),
    state.areas
      .filter((area) => !isPeopleDirectoryStore(area))
      .map(({ id, groupId }) => [id, groupId]),
  ]);
}
export function moveOrganizerEntry(entries, source, destination, edge) {
  if (source === destination) return false;
  const from = entries.indexOf(source);
  if (from >= 0) entries.splice(from, 1);
  const to = entries.indexOf(destination);
  entries.splice(to < 0 ? entries.length : to + Number(edge === 'after'), 0, source);
  return true;
}
export let areaOrganizer;
export function editAreaOrganizer() {
  dismissSidebarDrawer();
  const original = areaArrangement();
  const restoreId = state.restoreId;
  const sections = sidebarAreaSections();
  const editor = portalEditor(
    'Manage Areas',
    `<div class="area-organizer">
    <p class="organizer-instructions">Drag a grip, or select it for move controls.</p>
    <div class="area-organizer-list" data-reorder-group></div>
    <p class="organizer-no-group-drop" data-reorder-item="">Drop here to remove from group</p>
    <p class="area-organizer-error" role="status" hidden></p>
  </div>`,
    () => {
      const groups = sections.slice(0, -1);
      const names = groups.map((group) => group.name.trim());
      if (
        names.some((name) => !name) ||
        new Set(names.map((name) => name.toLowerCase())).size !== names.length
      ) {
        showAreaOrganizerError('Enter a different name for each group.');
        return false;
      }
      if (restoreId !== state.restoreId || original !== areaArrangement()) {
        showAreaOrganizerError(
          'Areas changed in another tab. Reopen Manage Areas to see the latest arrangement.',
        );
        return false;
      }
      const currentAreas = new Map(state.areas.map((area) => [area.id, area]));
      const collapsed = new Map(state.areaGroups.map((group) => [group.id, group.collapsed]));
      state.areaGroups = groups.map((group, index) => ({
        id: group.id,
        name: names[index],
        collapsed: collapsed.get(group.id) ?? false,
      }));
      const areaOrder = new Map(
        sections.map((section) => [
          section.id,
          section.areas
            .map(({ id }) => {
              const area = currentAreas.get(id);
              if (section.id) area.groupId = section.id;
              else delete area.groupId;
              return area;
            })
            .values(),
        ]),
      );
      // Preserve the slots other groups occupy in the shared Area array.
      state.areas = state.areas.map((area) =>
        isPeopleDirectoryStore(area) ? area : areaOrder.get(area.groupId ?? '').next().value,
      );
    },
    'Save changes',
    {
      headingAction:
        '<button type="button" class="text-button organizer-add-group" data-organizer-add>+ Add group</button>',
    },
  );
  areaOrganizer = {
    sections,
    list: editor.querySelector('.area-organizer-list'),
    openMove: null,
    token: uid(),
    restoreId,
    error: '',
  };
  if (!window.hqBridge?.tryAreaOrganizer(editor) && comparisonRenderers) renderAreaOrganizer();
}
export function organizerGrip(kind, item, expanded) {
  return `<button class="portal-icon-button organizer-grip" type="button" data-organizer-move="${kind}"
    data-organizer-id="${esc(item.id)}" aria-label="Move ${esc(item.name || 'new group')}" aria-expanded="${expanded}"
    data-reorder-handle data-reorder-button data-reorder-mouse-immediate><span aria-hidden="true">⠿</span></button>`;
}
export function organizerMoveControls(index, count, label, extra = '') {
  return `<div class="organizer-move-controls" role="group" aria-label="Move ${esc(label)}">
    <button type="button" class="text-button" data-organizer-step="-1"${index === 0 ? ' disabled' : ''}>Move up</button>
    <button type="button" class="text-button" data-organizer-step="1"${index === count - 1 ? ' disabled' : ''}>Move down</button>
    ${extra}
  </div>`;
}
export function renderAreaOrganizer(focus = areaOrganizer.openMove, editName = false) {
  if (window.hqBridge?.refreshAreaOrganizer()) {
    focusAreaOrganizer(focus, editName);
    return;
  }
  if (!comparisonRenderers) return;
  const { sections, list, openMove } = areaOrganizer;
  const groups = sections.slice(0, -1);
  const expanded = (kind, id) => openMove?.kind === kind && openMove.id === id;
  list.innerHTML = sections
    .map((section, index) => {
      const rows = section.areas
        .map((area, index) => {
          const open = expanded('area', area.id);
          const picker = `<label class="organizer-destination">Move to
        <select data-organizer-destination aria-label="Move ${esc(area.name)} to group">
          ${areaGroupOptions(groups, section.id)}</select></label>`;
          return `<li class="organizer-area" data-organizer-area data-reorder-item="${esc(area.id)}" data-reorder-handle-only>
        <div class="organizer-heading">${organizerGrip('area', area, open)}
          <span class="nav-icon" aria-hidden="true">${esc(area.icon)}</span><span>${esc(area.name)}</span></div>
        ${open ? organizerMoveControls(index, section.areas.length, area.name, picker) : ''}
      </li>`;
        })
        .join('');
      const areas = `<ul class="organizer-areas" data-reorder-group>${rows}</ul>`;
      if (!section.id)
        return `<div class="organizer-loose" data-organizer-section="" data-reorder-item="">${areas}</div>`;
      const groupOpen = expanded('group', section.id);
      return `<section class="organizer-group" data-organizer-section="${esc(section.id)}"
      data-reorder-item="${esc(section.id)}" data-reorder-handle-only>
      <div class="organizer-heading organizer-group-heading">
        <label class="organizer-group-name" title="Rename group"><input data-organizer-name
          aria-label="Group name" placeholder="Group name" maxlength="60" value="${esc(section.name)}">
          <span class="organizer-rename-icon" aria-hidden="true">✎</span>
        </label>
        ${organizerGrip('group', section, groupOpen)}
      </div>
      ${groupOpen ? organizerMoveControls(index, groups.length, section.name || 'new group', '<button type="button" class="text-button" data-organizer-remove>Remove group</button>') : ''}
      ${areas}
      ${rows ? '' : '<p class="organizer-empty">Drop an Area here</p>'}
    </section>`;
    })
    .join('');
  focusAreaOrganizer(focus, editName);
}
export function focusAreaOrganizer(focus, editName = false) {
  const { list } = areaOrganizer;
  if (!focus) return;
  const grip = [...list.querySelectorAll('[data-organizer-move]')].find(
    (button) =>
      button.dataset.organizerMove === focus.kind && button.dataset.organizerId === focus.id,
  );
  const target = editName ? grip?.parentElement.querySelector('[data-organizer-name]') : grip;
  target?.focus({
    preventScroll: true,
  });
  target?.scrollIntoView({
    block: 'nearest',
  });
}
export function organizerDropTarget(hit, source, y) {
  const area = source.hasAttribute('data-organizer-area');
  const noGroup = hit?.closest('.organizer-no-group-drop');
  if (area && noGroup)
    return {
      target: noGroup,
      edge: 'append',
    };
  const section = hit?.closest('[data-organizer-section]');
  if (!area && hit === source.parentElement) {
    const groups = [...hit.querySelectorAll(':scope > .organizer-group')];
    const next = groups.find((group) => y < group.getBoundingClientRect().top);
    const target = next ?? groups.at(-1);
    if (target && target !== source) return { target, edge: next ? 'before' : 'after' };
  }
  if (!section) return;
  if (!area && !section.dataset.organizerSection) return;
  const row = area && hit.closest('[data-organizer-area]');
  const target = row || section;
  if (target === source) return;
  if (area && !row)
    return {
      target,
      edge: 'append',
    };
  const { top, height } = target.getBoundingClientRect();
  return {
    target,
    edge: y < top + height / 2 ? 'before' : 'after',
  };
}
export function organizerMove(sourceId, targetId, group, { edge }) {
  if (!areaOrganizer || areaOrganizer.restoreId !== state.restoreId) return;
  return moveAreaOrganizerItem(
    sourceId,
    targetId,
    group.closest('[data-organizer-section]')?.dataset.organizerSection,
    edge,
  );
}
export function moveAreaOrganizerItem(sourceId, targetId, fromId, edge) {
  const { sections } = areaOrganizer;
  const focus = {
    kind: fromId === undefined ? 'group' : 'area',
    id: sourceId,
  };
  if (focus.kind === 'group') {
    const source = sections.find((section) => section.id === sourceId);
    const destination = sections.find((section) => section.id === targetId);
    if (!source || !destination?.id) return;
    moveOrganizerEntry(sections, source, destination, edge);
  } else {
    const from = sections.find((section) => section.id === fromId);
    const to =
      edge === 'append'
        ? sections.find((section) => section.id === targetId)
        : sections.find((section) => section.areas.some((area) => area.id === targetId));
    const source = from?.areas.find((area) => area.id === sourceId);
    if (!source || !to) return;
    if (from !== to) from.areas.splice(from.areas.indexOf(source), 1);
    const destination =
      edge === 'append' ? undefined : to.areas.find((area) => area.id === targetId);
    moveOrganizerEntry(to.areas, source, destination, edge);
  }
  areaOrganizer.openMove = null;
  renderAreaOrganizer(focus);
}
export let areaOrganizerFields;
export function setAreaOrganizer(next) {
  return (areaOrganizer = next);
}
let initialized = false;
export function initializeAreaOrganizerModule() {
  if (initialized) return;
  initialized = true;
  areaOrganizerFields = document.querySelector('#fields');
  bindReordering(areaOrganizerFields, organizerMove, undefined, {
    findDrop: organizerDropTarget,
    scrollContainer: () => areaOrganizer?.list,
  });
  areaOrganizerFields.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (
      !button ||
      button.closest('[data-react-area-organizer]')?.dataset?.reactAreaOrganizer !== undefined ||
      !areaOrganizer?.list.contains(button)
    )
      return;
    const { sections, openMove } = areaOrganizer;
    const { organizerMove: kind, organizerId: id, organizerStep: step } = button.dataset;
    if (kind) {
      const focus = {
        kind,
        id,
      };
      areaOrganizer.openMove = openMove?.kind === kind && openMove.id === id ? null : focus;
      renderAreaOrganizer(focus);
    } else if (step && openMove) {
      const section = sections.find(
        (section) =>
          section.id === button.closest('[data-organizer-section]').dataset.organizerSection,
      );
      const entries = openMove.kind === 'group' ? sections : section.areas;
      const index = entries.findIndex((item) => item.id === openMove.id);
      const destination = index + Number(step);
      if (
        destination < 0 ||
        destination >= entries.length ||
        (openMove.kind === 'group' && !entries[destination].id)
      )
        return;
      moveOrganizerEntry(
        entries,
        entries[index],
        entries[destination],
        step === '1' ? 'after' : 'before',
      );
      renderAreaOrganizer();
    } else if (button.hasAttribute('data-organizer-remove') && openMove?.kind === 'group') {
      const index = sections.findIndex((section) => section.id === openMove.id);
      const [removed] = sections.splice(index, 1);
      sections.at(-1).areas.push(...removed.areas);
      areaOrganizer.openMove = null;
      renderAreaOrganizer();
      document.querySelector('[data-organizer-add]').focus();
    }
  });
  areaOrganizerFields.addEventListener('input', (event) => {
    if (
      event.target.closest('[data-react-area-organizer]')?.dataset?.reactAreaOrganizer !==
        undefined ||
      !event.target.hasAttribute('data-organizer-name') ||
      !areaOrganizer?.list.contains(event.target)
    )
      return;
    const id = event.target.closest('[data-organizer-section]').dataset.organizerSection;
    const group = areaOrganizer.sections.find((section) => section.id === id);
    group.name = event.target.value;
    const grip = event.target
      .closest('.organizer-group-heading')
      .querySelector('[data-organizer-move="group"]');
    grip.setAttribute('aria-label', `Move ${group.name.trim() || 'new group'}`);
    for (const picker of areaOrganizer.list.querySelectorAll('[data-organizer-destination]')) {
      picker.innerHTML = areaGroupOptions(areaOrganizer.sections.slice(0, -1), picker.value);
    }
  });
  areaOrganizerFields.addEventListener('change', (event) => {
    if (
      event.target.closest('[data-react-area-organizer]')?.dataset?.reactAreaOrganizer !==
        undefined ||
      !event.target.hasAttribute('data-organizer-destination') ||
      !areaOrganizer?.list.contains(event.target)
    )
      return;
    const row = event.target.closest('[data-organizer-area]');
    organizerMove(row.dataset.reorderItem, event.target.value, row.parentElement, {
      edge: 'append',
    });
  });
  document.querySelector('#edit-heading-action').addEventListener('click', (event) => {
    if (
      event.target.closest('[data-react-organizer-add]')?.dataset?.reactOrganizerAdd !==
        undefined ||
      !event.target.closest('[data-organizer-add]') ||
      !areaOrganizer
    )
      return;
    const group = {
      id: uid(),
      name: '',
      areas: [],
    };
    areaOrganizer.sections.splice(-1, 0, group);
    areaOrganizer.openMove = null;
    renderAreaOrganizer(
      {
        kind: 'group',
        id: group.id,
      },
      true,
    );
  });
}
