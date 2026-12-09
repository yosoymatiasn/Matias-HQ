import { appEntryPath } from '../app/navigation';
import { defaultAreaGroups } from '../domain/area-groups';
import { nativePreviewMarkup } from '../compat/rendering-mode';
import {
  appearance,
  applyAppearance,
  openAppearance,
  readAppearance,
  renderTopBar,
  setAppearance,
  themePalettes,
} from './account.js';
import { day, emptyHqState, makeArea, state } from './app.js';
import { esc } from './html.js';
import { edit } from './editor-routing.js';
import { toast } from './browser-feedback.js';
import { defaultSidebar } from './backup.js';
import { defaultDailyInputs, openDailyHistory } from './daily-history.js';
import { renderDashboardRoundup } from './dashboard.js';
import { showMusicDock } from './music.js';
import { renderNycUpcoming } from './nyc-schedules.js';
import { NYC_ROUTE, editNyc, nycEntries, nycMatches, nycSection } from './nyc.js';
import { RELATIONSHIPS_ID, peopleDirectoryURL, personById, personURL } from './people.js';
import { PINBOARD_ROUTE } from './pinboard.js';
import { areaPageActions, portalById, portalCardMarkup } from './portal-cards.js';
import { renderPortalTabs } from './portal-tabs.js';
import { openHqSearch } from './search.js';
import { spanishReadings } from './spanish-reading.js';
import { editTaskDate, localDateOffset } from './task-dates.js';
import { focusPanel } from './today-plan.js';
export const SANDBOX_ROUTE = '#sandbox';
export const sandboxAreaId = 'sandbox-example';
export let sandboxAreaRoute;
export let sandboxCatalog;
export let sandboxParams;
export let sandboxSampleId;
export let sandboxPreview;
export const sandboxMinWidth = 200;
export const sandboxMaxWidth = 1600;
export const sandboxWidths = [240, 320, 390, 520, 768, 1200];
export let sandboxColumns;
export let sandboxAppearance;
export function sandboxCard(owner, route, cardId) {
  const card = owner?.cards.find((card) => card.id === cardId);
  return card
    ? portalCardMarkup(owner, route, card)
    : '<p class="empty">This sample was removed. Reset the preview to restore it.</p>';
}
export function sandboxAreaCard(cardId) {
  return sandboxCard(portalById(sandboxAreaId), sandboxAreaId, cardId);
}
export function sandboxNycSample(events) {
  const entries = nycEntries().filter(nycMatches);
  return `<span id="nyc-list-status" class="visually-hidden" role="status"></span><div id="nyc-results">${
    events
      ? renderNycUpcoming(entries)
      : state.nycCategories.length
        ? nycSection(
            state.nycCategories[0],
            entries.filter((entry) => entry.section === state.nycCategories[0].id),
            false,
          )
        : '<p class="empty">Reset the preview to restore the category.</p>'
  }</div>`;
}
export function sandboxPhoto(hue) {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 240;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return '';
  const gradient = ctx.createLinearGradient(0, 0, 320, 240);
  gradient.addColorStop(0, `hsl(${hue} 25% 35%)`);
  gradient.addColorStop(1, `hsl(${hue + 35} 32% 78%)`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 320, 240);
  ctx.fillStyle = '#ffffff55';
  ctx.beginPath();
  ctx.arc(184, 108, 45, 0, Math.PI * 2);
  ctx.fill();
  return canvas.toDataURL('image/jpeg', 0.7);
}
export function sandboxFixture(preferences) {
  const data = emptyHqState({
    ...preferences,
    sidebar: {
      ...defaultSidebar,
    },
    appearance: readAppearance(
      JSON.stringify({
        palette: sandboxParams.get('palette'),
        mode: sandboxParams.get('mode'),
      }),
    ),
  });
  data.areaGroups = defaultAreaGroups();
  const card = (id, type, title, items = [], options = {}) => ({
    id,
    type,
    title,
    items,
    ...(type === 'photos'
      ? {
          galleryFrame: 'auto',
        }
      : {}),
    ...options,
  });
  const task = (id, text, options = {}) => ({
    id,
    text,
    done: false,
    ...options,
  });
  const link = (id, name, path = '') => ({
    id,
    name,
    url: `https://example.org/${path}`,
  });
  const today = day();
  const tasks = [
    task('submit', 'Review the self-tape and send the strongest take', {
      dueDate: localDateOffset(today, -1),
      notes: 'Check the opening, sound, and filename before sending.',
      links: [
        {
          name: 'Submission instructions',
          url: 'https://example.org/submission',
        },
      ],
    }),
    task('read', 'Read the next scene', {
      dueDate: today,
    }),
    task('call', 'Call the rehearsal space'),
    task('print', 'Print the sides', {
      done: true,
    }),
  ];
  const routine = [
    task('voice', 'Warm up voice and speech'),
    task('page', 'Read one page aloud with a clear intention'),
  ];
  const links = [
    link('calendar', 'Rehearsal calendar', 'calendar'),
    link('notes-link', 'Scene notes and references', 'notes'),
  ];
  const photos = [156, 38, 215].map((hue, i) => ({
    id: 'sample-image-' + i,
    title: 'Sample photo ' + (i + 1),
    image: sandboxPhoto(hue),
  }));
  data.media = photos.filter((photo) => photo.image);
  const items = photos.map(({ id, image, title }) => ({
    id,
    title,
    detail: '',
    url: '',
    ...(image
      ? {
          mediaId: id,
        }
      : {}),
  }));
  const area = {
    ...makeArea(sandboxAreaId, 'Creative practice', '◇', ''),
    tasks,
    routine,
    links,
    notes: 'Start with one clear choice. Read the scene once before taking notes.',
    tabs: [
      {
        id: 'work',
        title: 'Work',
      },
      {
        id: 'references',
        title: 'Materials and references',
      },
    ],
    cards: [
      card('tasks', 'tasks', 'Next actions', [], {
        tint: 'butter',
      }),
      card('routine', 'routine', 'Practice'),
      card('links', 'links', 'Quick launch'),
      card('notes', 'notes', 'Rehearsal notes'),
      card('empty', 'tasks', 'Next actions'),
      card(
        'tiles',
        'links',
        'References',
        links.map((entry) => ({
          ...entry,
          visual: {
            icon: '↗',
          },
        })),
        {
          linkLayout: 'grid',
        },
      ),
      card(
        'reading',
        'reading',
        'Scene readings',
        [
          {
            id: 'scene-note',
            title: 'The first read',
            kind: 'Practice note',
            source: '',
            minutes: '2',
            url: '',
            text: 'Read once without stopping. Then read the first page out loud and notice where the thought changes.',
          },
          {
            id: 'script',
            title: 'Scene study notes',
            kind: 'Reference',
            source: '',
            minutes: '5',
            url: 'https://example.org/reading',
          },
        ],
        {
          readingPickId: 'scene-note',
        },
      ),
      card('photo', 'photos', 'Photo', items.slice(0, 1), {
        width: 'full',
      }),
      card('gallery', 'photos', 'Gallery', items),
      card('favorites', 'music-favorites', 'Favorites', [
        {
          id: 'spotify:track:0000000000000000000001',
          title: 'After Hours',
          artist: 'Sample artist',
        },
      ]),
      card('upcoming', 'upcoming', 'Upcoming'),
    ],
  };
  for (const entry of area.cards)
    entry.tabId = ['tiles', 'reading', 'photo', 'gallery'].includes(entry.id)
      ? 'references'
      : 'work';
  const person = {
    id: 'sample-person',
    name: 'Sam Rivera',
    obsidian: '',
    birthday: {
      month: 12,
      day: 4,
    },
    cards: [
      card('person-note', 'notes', 'Notes', [], {
        note: 'Ask how rehearsal went.',
      }),
      card('reminders', 'tasks', 'Reminders', [
        task('check-in', 'Confirm next week’s rehearsal', {
          dueDate: today,
        }),
      ]),
    ],
  };
  const spanish = makeArea('spanish', 'Spanish', '◇', '');
  spanish.cards = ['Cuento', 'Crónica'].map((format, index) => {
    const id = ['cuentos', 'cronicas'][index];
    const entries = spanishReadings
      .filter((reading) => reading[0] === format)
      .slice(0, 2)
      .map(([kind, title, source, minutes, url], i) => ({
        id: id + '-' + i,
        kind,
        title,
        source,
        minutes,
        url,
      }));
    return card(id, 'reading', ['Cuentos', 'Crónicas'][index], entries, {
      readingPickId: entries[0].id,
    });
  });
  data.areas = [
    area,
    spanish,
    {
      ...makeArea(RELATIONSHIPS_ID, 'Relationships', '○', ''),
      people: [person],
      cards: [],
    },
  ];
  data.pinboard.cards = [
    card(
      'groceries',
      'tasks',
      'Grocery list',
      ['Protein', 'Fruit', 'Paper towels?', 'Snack meals'].map((text, i) =>
        task('grocery-' + i, text),
      ),
      {
        tint: 'butter',
      },
    ),
  ];
  if (sandboxSampleId === 'pinboardPage') {
    data.pinboard.cards[0].width = 'half';
    data.pinboard.cards.push(
      card('pin-photo', 'photos', 'Photo', items.slice(0, 1), {
        width: 'half',
      }),
      card('pin-note', 'notes', 'Note', [], {
        width: 'half',
        note: 'Pick up the coat on the way home.',
      }),
      card('pin-reminders', 'tasks', 'Reminders', [task('pin-call', 'Call the rehearsal space')]),
      card('pin-links', 'links', 'Links', links),
      card('pin-gallery', 'photos', 'Gallery', items, {
        width: 'wide',
      }),
    );
    data.pinboard.slots = {
      4: [
        {
          id: 'groceries',
          row: 1,
          start: 0,
        },
        {
          id: 'pin-photo',
          row: 1,
          start: 1,
        },
        {
          id: 'pin-reminders',
          row: 1,
          start: 2,
        },
        {
          id: 'pin-note',
          row: 2,
          start: 0,
        },
        {
          id: 'pin-links',
          row: 2,
          start: 2,
        },
        {
          id: 'pin-gallery',
          row: 3,
          start: 0,
        },
      ],
    };
  }
  const dailySteps = routine.map((entry) => ({
    ...entry,
    id: 'daily-' + entry.id,
  }));
  dailySteps.push(
    ...spanish.cards.map((rotation, index) =>
      task('daily-' + rotation.id, ['Read one cuento', 'Read one crónica'][index], {
        readingRotation: {
          areaId: spanish.id,
          cardId: rotation.id,
        },
      }),
    ),
  );
  const routines = makeArea('routines', 'Routines', '↻', '');
  routines.cards = [
    card('sample-daily', 'routine', 'Morning', dailySteps, {
      note: 'Give the first few minutes to something that matters.',
      dashboardRoutine: {
        mode: 'always',
      },
    }),
    card('sample-evening', 'routine', 'Evening', [task('daily-wind-down', 'Read a few pages')]),
  ];
  data.areas.push(routines);
  data.nycCategories = [
    {
      id: 'events',
      name: 'Live performances',
    },
  ];
  data.nyc = [
    {
      ...link('concert', 'Chamber music by the water', 'concert'),
      section: 'events',
      note: 'Check the program before heading out.',
      neighborhood: 'DUMBO',
      tags: 'Music',
      starred: true,
      flags: ['free'],
      schedules: [
        {
          repeat: 'weekly',
          days: [0, 1, 2, 3, 4, 5, 6],
          time: '19:00',
          endTime: '20:00',
        },
      ],
    },
    {
      ...link('screening', 'Independent film screenings', 'film'),
      section: 'events',
      note: '',
      neighborhood: 'Brooklyn',
      tags: 'Film',
      flags: [],
    },
  ];
  data.dayHistory = {
    [today]: {
      routines: [],
      tasks: [
        {
          id: 'printed',
          text: 'Print the sides',
          area: area.name,
        },
      ],
      inputs: {},
      plan: {
        intention: 'Finish one thing with care.',
        priorities: [
          {
            id: 'sample-focus',
            text: tasks[0].text,
            area: area.name,
            status: 'pending',
            source: {
              id: 'submit',
              area: area.id,
              card: 'tasks',
              type: 'area-task',
            },
          },
        ],
      },
    },
  };
  data.dailyInputs = structuredClone(defaultDailyInputs);
  data.dev = {
    board: '',
    notes: [
      {
        id: 'sample-note',
        text: 'Compare the grocery card at narrow and wide widths.',
        date: today,
      },
    ],
  };
  return data;
}
export function sandboxOptions(selected) {
  const groups = new Map();
  for (const [id, { label, group }] of Object.entries(sandboxCatalog)) {
    if (!groups.has(group)) groups.set(group, []);
    groups
      .get(group)
      .push(`<option value="${id}"${id === selected ? ' selected' : ''}>${esc(label)}</option>`);
  }
  return [...groups]
    .map(([group, options]) => `<optgroup label="${group}">${options.join('')}</optgroup>`)
    .join('');
}
export function sandboxFrameURL(sample) {
  const url = new URL(
    'sandbox.html',
    new URL(appEntryPath(), location.href ?? 'http://localhost/'),
  );
  const theme = sandboxAppearance ?? appearance;
  url.searchParams.set('sandbox-preview', sample);
  url.searchParams.set('palette', theme.palette);
  url.searchParams.set('mode', theme.mode);
  url.hash = sandboxCatalog[sample].route ?? sandboxAreaRoute;
  return url.href;
}
export function sandboxColumnMarkup({ sample, width }, index) {
  const { label } = sandboxCatalog[sample];
  return `<section class="sandbox-column" style="--preview-width:${width}px" data-sandbox-column="${index}" aria-label="${esc(label)} preview ${index + 1}">
    <div class="sandbox-column-head">
      <select data-sandbox-sample aria-label="Component for preview ${index + 1}">${sandboxOptions(sample)}</select>
      <button type="button" class="portal-icon-button" data-sandbox-action="remove" aria-label="Remove preview ${index + 1}" title="Remove preview">×</button>
    </div>
    <div class="sandbox-width-control">
      <label>Width <input data-sandbox-width type="number" min="${sandboxMinWidth}" max="${sandboxMaxWidth}" value="${width}" aria-label="Width of preview ${index + 1} in pixels"> px</label>
      <select data-sandbox-preset aria-label="Width presets for preview ${index + 1}">
        <option value="">Presets</option>
        ${sandboxWidths.map((preset) => `<option value="${preset}">${preset} px</option>`).join('')}
      </select>
    </div>
    <div class="sandbox-column-tools">
      <button type="button" class="text-button" data-sandbox-action="duplicate">Duplicate</button>
      <button type="button" class="text-button" data-sandbox-action="reset">Reset preview</button>
    </div>
    <iframe data-sandbox-frame sandbox="allow-scripts allow-forms" title="${esc(label)} at ${width} pixels" src="${esc(sandboxFrameURL(sample))}"></iframe>
  </section>`;
}
export function renderSandbox() {
  const theme = sandboxAppearance ?? appearance;
  return `<section class="sandbox-workspace">
    <div class="sandbox-toolbar">
      <form data-sandbox-add>
        <select name="sample" aria-label="Component to add">${sandboxOptions('groceries')}</select>
        <button type="submit" class="primary">Add preview</button>
      </form>
      <div class="sandbox-theme">
        <label>Palette <select data-sandbox-theme="palette" aria-label="Preview palette">${Object.entries(
          themePalettes,
        )
          .map(
            ([id, [name]]) =>
              `<option value="${id}"${theme.palette === id ? ' selected' : ''}>${esc(name)}</option>`,
          )
          .join('')}</select></label>
        <label>Mode <select data-sandbox-theme="mode" aria-label="Preview mode"><option value="light">Light</option><option value="dark"${theme.mode === 'dark' ? ' selected' : ''}>Dark</option></select></label>
      </div>
    </div>
    <p class="sandbox-hint">Compare real HQ components using sample data. Each preview is independent.</p>
    <div class="sandbox-board" data-sandbox-board>${sandboxColumns.map(sandboxColumnMarkup).join('') || '<p class="empty">Choose a component to add a preview.</p>'}</div>
  </section>`;
}
export function updateSandboxColumn(column, preview, reset = false) {
  const frame = column.querySelector('[data-sandbox-frame]');
  const label = sandboxCatalog[preview.sample].label;
  column.style.setProperty('--preview-width', preview.width + 'px');
  column.querySelector('[data-sandbox-width]').value = preview.width;
  column.setAttribute(
    'aria-label',
    label + ' preview ' + (Number(column.dataset.sandboxColumn) + 1),
  );
  frame.title = label + ' at ' + preview.width + ' pixels';
  if (reset) {
    const replacement = frame.cloneNode(false);
    replacement.src = sandboxFrameURL(preview.sample);
    frame.replaceWith(replacement);
  }
}
export function rebuildSandboxBoard(focusIndex) {
  const board = document.querySelector('[data-sandbox-board]');
  const columns = [...board.querySelectorAll('[data-sandbox-column]')];
  board.querySelector('.empty')?.remove();
  const retained = new Set();
  sandboxColumns.forEach((preview, index) => {
    let column = columns.find((item) => item.sandboxPreview === preview);
    if (!column) {
      board.insertAdjacentHTML('beforeend', sandboxColumnMarkup(preview, index));
      column = board.lastElementChild;
      column.sandboxPreview = preview;
    }
    retained.add(column);
    column.dataset.sandboxColumn = index;
    column
      .querySelector('[data-sandbox-sample]')
      .setAttribute('aria-label', 'Component for preview ' + (index + 1));
    column
      .querySelector('[data-sandbox-width]')
      .setAttribute('aria-label', 'Width of preview ' + (index + 1) + ' in pixels');
    column
      .querySelector('[data-sandbox-action="remove"]')
      .setAttribute('aria-label', 'Remove preview ' + (index + 1));
    column
      .querySelector('[data-sandbox-preset]')
      .setAttribute('aria-label', 'Width presets for preview ' + (index + 1));
    updateSandboxColumn(column, preview);
  });
  for (const column of columns) if (!retained.has(column)) column.remove();
  if (!sandboxColumns.length)
    board.innerHTML = '<p class="empty">Choose a component to add a preview.</p>';
  const next = board.querySelector(`[data-sandbox-column="${focusIndex}"] [data-sandbox-width]`);
  if (next) next.focus();
  else document.querySelector('[data-sandbox-add] select').focus();
}
let sandboxStarted = false;
export function initializeSandbox() {
  if (sandboxStarted) return;
  sandboxStarted = true;
  if (sandboxPreview) {
    const root = document.documentElement;
    root.dataset.sandboxPreview = sandboxPreview.group.toLowerCase();
    if (sandboxSampleId === 'spotify') root.dataset.sandboxSpotify = '';
    sandboxPreview.open?.();
    window.addEventListener('message', (event) => {
      if (
        event.source !== window.parent ||
        event.origin !== new URL(location.href).origin ||
        event.data?.type !== 'hq-sandbox-appearance'
      )
        return;
      const { palette, mode } = event.data;
      if (!Object.hasOwn(themePalettes, palette) || !['light', 'dark'].includes(mode)) return;
      setAppearance(
        (state.preferences.appearance = {
          palette,
          mode,
        }),
      );
      applyAppearance(appearance);
    });
    if (typeof ResizeObserver === 'undefined') return;
    const main = document.querySelector('#main');
    const measure = () => {
      const dialog = document.querySelector('dialog[open]');
      const minHeight = dialog
        ? 640
        : sandboxSampleId === 'spotify'
          ? 250
          : sandboxPreview.group === 'Pages'
            ? 500
            : 135;
      const height = Math.min(
        1100,
        Math.max(minHeight, Math.ceil(main.getBoundingClientRect().bottom + scrollY + 8)),
      );
      window.parent.postMessage(
        {
          type: 'hq-sandbox-height',
          height,
        },
        '*',
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(main);
    const dialogs = new MutationObserver(measure);
    for (const dialog of document.querySelectorAll('dialog'))
      dialogs.observe(dialog, {
        attributeFilter: ['open'],
      });
    document.addEventListener(
      'click',
      (event) => {
        if (event.target.closest('[data-sandbox-reopen]')) sandboxPreview.open();
        const link = event.target.closest('a[href]');
        if (link && !link.getAttribute('href').startsWith('#')) {
          event.preventDefault();
          toast('External link · sample preview');
        }
      },
      true,
    );
    return;
  }
  document.addEventListener('submit', (event) => {
    if (!event.target.matches?.('form[data-sandbox-add]')) return;
    event.preventDefault();
    const sample = event.target.elements.sample.value;
    if (!Object.hasOwn(sandboxCatalog, sample)) return;
    sandboxColumns.push({
      sample,
      width: sandboxCatalog[sample].group === 'Pages' ? 768 : 390,
    });
    rebuildSandboxBoard(sandboxColumns.length - 1);
  });
  document.addEventListener('change', (event) => {
    const { target } = event;
    const column = target.closest?.('[data-sandbox-column]');
    if (target.dataset.sandboxTheme) {
      const setting = target.dataset.sandboxTheme;
      sandboxAppearance = {
        ...(sandboxAppearance ?? appearance),
        [setting]: target.value,
      };
      for (const frame of document.querySelectorAll('[data-sandbox-frame]')) {
        frame.contentWindow.postMessage(
          {
            type: 'hq-sandbox-appearance',
            ...sandboxAppearance,
          },
          '*',
        );
      }
    } else if (column && target.hasAttribute('data-sandbox-sample')) {
      const preview = column.sandboxPreview;
      preview.sample = target.value;
      updateSandboxColumn(column, preview, true);
    } else if (column && target.hasAttribute('data-sandbox-width')) {
      const preview = column.sandboxPreview;
      preview.width = Math.max(
        sandboxMinWidth,
        Math.min(sandboxMaxWidth, Math.round(target.valueAsNumber || preview.width)),
      );
      updateSandboxColumn(column, preview);
    } else if (column && target.hasAttribute('data-sandbox-preset') && target.value) {
      const preview = column.sandboxPreview;
      preview.width = Number(target.value);
      target.value = '';
      updateSandboxColumn(column, preview);
    }
  });
  document.addEventListener('input', (event) => {
    const field = event.target;
    if (!field.matches?.('[data-sandbox-width]') || !field.validity.valid || !field.value) return;
    const column = field.closest('[data-sandbox-column]');
    const preview = column.sandboxPreview;
    preview.width = field.valueAsNumber;
    updateSandboxColumn(column, preview);
  });
  document.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    const column = button?.closest('[data-sandbox-column]');
    if (!column) return;
    const index = Number(column.dataset.sandboxColumn);
    const preview = sandboxColumns[index];
    const { sandboxAction } = button.dataset;
    if (sandboxAction === 'reset') updateSandboxColumn(column, preview, true);
    else if (sandboxAction === 'remove') {
      sandboxColumns.splice(index, 1);
      rebuildSandboxBoard(Math.min(index, sandboxColumns.length - 1));
    } else if (sandboxAction === 'duplicate') {
      sandboxColumns.push({
        ...preview,
      });
      rebuildSandboxBoard(sandboxColumns.length - 1);
    }
  });
  window.addEventListener('message', (event) => {
    const { type, height } = event.data ?? {};
    if (type !== 'hq-sandbox-height' || !Number.isInteger(height) || height < 100 || height > 1100)
      return;
    const frame = [...document.querySelectorAll('[data-sandbox-frame]')].find(
      (item) => item.contentWindow === event.source,
    );
    if (frame) frame.style.height = height + 'px';
  });
}
export function bindSandboxColumns() {
  document.querySelectorAll('[data-sandbox-column]').forEach((column, index) => {
    column.sandboxPreview = sandboxColumns[index];
  });
}
let initialized = false;
export function initializeSandboxModule() {
  if (initialized) return;
  initialized = true;
  sandboxAreaRoute = '#' + sandboxAreaId;
  sandboxCatalog = {
    groceries: {
      group: 'Cards',
      label: 'Grocery list',
      route: PINBOARD_ROUTE,
      render: nativePreviewMarkup
        ? () => sandboxCard(state.pinboard, PINBOARD_ROUTE, 'groceries')
        : undefined,
    },
    tasks: {
      group: 'Cards',
      label: 'Next actions',
      render: nativePreviewMarkup ? () => sandboxAreaCard('tasks') : undefined,
    },
    empty: {
      group: 'Cards',
      label: 'Empty task list',
      render: nativePreviewMarkup ? () => sandboxAreaCard('empty') : undefined,
    },
    routine: {
      group: 'Cards',
      label: 'Routine steps',
      render: nativePreviewMarkup ? () => sandboxAreaCard('routine') : undefined,
    },
    reminders: {
      group: 'Cards',
      label: 'People reminders',
      route: '#relationships/person/sample-person',
      render: nativePreviewMarkup
        ? () => {
            const person = personById('sample-person');
            return sandboxCard(person, personURL(person.id), 'reminders');
          }
        : undefined,
    },
    notes: {
      group: 'Cards',
      label: 'Note',
      render: nativePreviewMarkup ? () => sandboxAreaCard('notes') : undefined,
    },
    links: {
      group: 'Cards',
      label: 'Links · list',
      render: nativePreviewMarkup ? () => sandboxAreaCard('links') : undefined,
    },
    tiles: {
      group: 'Cards',
      label: 'Links · grid',
      render: nativePreviewMarkup ? () => sandboxAreaCard('tiles') : undefined,
    },
    reading: {
      group: 'Cards',
      label: 'Reading Rotation',
      render: nativePreviewMarkup ? () => sandboxAreaCard('reading') : undefined,
    },
    photo: {
      group: 'Cards',
      label: 'Gallery · one photo',
      render: nativePreviewMarkup ? () => sandboxAreaCard('photo') : undefined,
    },
    gallery: {
      group: 'Cards',
      label: 'Gallery · thumbnails',
      render: nativePreviewMarkup ? () => sandboxAreaCard('gallery') : undefined,
    },
    favorites: {
      group: 'Cards',
      label: 'Spotify Favorites',
      render: nativePreviewMarkup ? () => sandboxAreaCard('favorites') : undefined,
    },
    upcoming: {
      group: 'Cards',
      label: 'Upcoming',
      render: nativePreviewMarkup ? () => sandboxAreaCard('upcoming') : undefined,
    },
    focus: {
      group: 'Modules',
      label: 'Today’s Focus',
      route: '#home',
      render: nativePreviewMarkup ? () => focusPanel() : undefined,
    },
    comingUp: {
      group: 'Modules',
      label: 'Dashboard Coming up',
      route: '#home',
      render: nativePreviewMarkup ? () => renderDashboardRoundup(new Date()) : undefined,
    },
    tabs: {
      group: 'Modules',
      label: 'Area tab bar',
      render: nativePreviewMarkup
        ? () => renderPortalTabs(portalById(sandboxAreaId), sandboxAreaId)
        : undefined,
    },
    header: {
      group: 'Modules',
      label: 'Area header',
      render: nativePreviewMarkup
        ? () =>
            renderTopBar({
              areaPage: true,
              title: 'Creative practice',
              pageActions: areaPageActions(),
            })
        : undefined,
    },
    nycCard: {
      group: 'Modules',
      label: 'Around Town category',
      route: NYC_ROUTE,
      render: nativePreviewMarkup ? () => sandboxNycSample(false) : undefined,
    },
    nycEvents: {
      group: 'Modules',
      label: 'Around Town events',
      route: NYC_ROUTE,
      render: nativePreviewMarkup ? () => sandboxNycSample(true) : undefined,
    },
    spotify: {
      group: 'Modules',
      label: 'Spotify dock',
      render: nativePreviewMarkup ? () => '' : undefined,
      open: () => showMusicDock(true),
    },
    addLink: {
      group: 'Dialogs',
      label: 'Around Town · Add link',
      route: NYC_ROUTE,
      open: () => editNyc(),
    },
    linkDetails: {
      group: 'Dialogs',
      label: 'Around Town · Link details',
      route: NYC_ROUTE,
      open: () => {
        editNyc();
        document.querySelector('details:has(.nyc-link-note)').open = true;
      },
    },
    editTask: {
      group: 'Dialogs',
      label: 'Edit task',
      open: () => editTaskDate('area-task', sandboxAreaId, 'tasks', 'submit'),
    },
    cardSettings: {
      group: 'Dialogs',
      label: 'Card settings',
      open: () => edit('card-settings', undefined, 'tasks'),
    },
    addCard: {
      group: 'Dialogs',
      label: 'Add card',
      open: () => edit('new-card'),
    },
    search: {
      group: 'Dialogs',
      label: 'Search HQ',
      open: () => openHqSearch(),
    },
    history: {
      group: 'Dialogs',
      label: 'Daily history',
      open: () => openDailyHistory(),
    },
    appearance: {
      group: 'Dialogs',
      label: 'Appearance',
      open: () => openAppearance(),
    },
    dev: {
      group: 'Dialogs',
      label: 'Dev panel',
      open: () => document.querySelector('#dev-open').click(),
    },
    dashboardPage: {
      group: 'Pages',
      label: 'Dashboard',
      route: '#home',
    },
    areaPage: {
      group: 'Pages',
      label: 'Area',
      route: sandboxAreaRoute,
    },
    pinboardPage: {
      group: 'Pages',
      label: 'Pinboard',
      route: PINBOARD_ROUTE,
    },
    nycPage: {
      group: 'Pages',
      label: 'Around Town',
      route: NYC_ROUTE,
    },
    peoplePage: {
      group: 'Pages',
      label: 'People',
      route: peopleDirectoryURL,
    },
    personPage: {
      group: 'Pages',
      label: 'Person profile',
      route: '#relationships/person/sample-person',
    },
    dailyPage: {
      group: 'Pages',
      label: 'Routines Area',
      route: '#routines',
    },
  };
  sandboxParams = new URL(location.href ?? 'http://localhost/').searchParams;
  sandboxSampleId = sandboxParams.get('sandbox-preview');
  sandboxPreview = Object.hasOwn(sandboxCatalog, sandboxSampleId)
    ? sandboxCatalog[sandboxSampleId]
    : undefined;
  sandboxColumns = [240, 520].map((width) => ({
    sample: 'groceries',
    width,
  }));
}
