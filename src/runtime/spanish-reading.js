import { comparisonRenderers } from '../compat/rendering-mode';
import { actionOccurs } from './action-schedule.js';
import { collection, day, dialog, esc, removeListItem, save, state } from './app.js';
import { field } from './editor-routing.js';
import { render } from './page-render.js';
import { nycValidDate } from './nyc-schedules.js';
import { safePortalLink } from './obsidian-references.js';
import {
  optionalField,
  portalById,
  portalCardLabel,
  portalEditor,
  workspaceCardBoards,
} from './portal-cards.js';
import { commitReadingDraft } from './reading-dialog.js';
export const spanishReadingRounds = [
  [
    [
      'Cuento',
      'Continuidad de los parques',
      'Julio Cortázar · Ciudad Seva',
      '2–3',
      'https://ciudadseva.com/texto/continuidad-de-los-parques/',
    ],
    ['Artículo', 'Manija', 'El Gato y La Caja', '7–10', 'https://elgatoylacaja.com/notas/manija'],
    [
      'Crónica',
      'El verdadero peso del mate',
      'Revista Anfibia',
      '5–8',
      'https://www.revistaanfibia.com/el-verdadero-peso-del-mate/',
    ],
  ],
  [
    [
      'Cuento',
      'El cautivo',
      'Jorge Luis Borges · Ciudad Seva',
      '1–2',
      'https://ciudadseva.com/texto/el-cautivo/',
    ],
    [
      'Explicador',
      'Tormenta de Santa Rosa: mito y realidad',
      'Chequeado',
      '3–5',
      'https://chequeado.com/el-explicador/tormenta-de-santa-rosa-entre-el-mito-y-la-realidad-que-dicen-los-datos/',
    ],
    [
      'Transcripción',
      'Las reglas del juego',
      'Radio Ambulante',
      '15–20',
      'https://radioambulante.org/transcripcion/las-reglas-del-juego-transcripcion',
    ],
  ],
  [
    [
      'Cuento',
      'Las medias de los flamencos',
      'Horacio Quiroga · Ciudad Seva',
      '5–7',
      'https://ciudadseva.com/texto/las-medias-de-los-flamencos/',
    ],
    [
      'Explicador',
      'Por qué se producen los incendios en el Delta',
      'Chequeado',
      '4–6',
      'https://chequeado.com/el-explicador/incendios-en-el-delta-por-que-se-producen-y-cuales-son-los-principales-factores-que-influyen/',
    ],
    [
      'Artículo',
      'Tita Merello, artista fundamental de nuestra cultura',
      'Secretaría de Cultura',
      '3–5',
      'https://www.argentina.gob.ar/noticias/tita-merello-artista-fundamental-de-nuestra-cultura-0',
    ],
  ],
  [
    [
      'Cuento',
      'Casa tomada',
      'Julio Cortázar · Ciudad Seva',
      '6–9',
      'https://ciudadseva.com/texto/casa-tomada/',
    ],
    [
      'Explicador',
      'Boleta única: qué es y dónde se usa',
      'Chequeado',
      '5–7',
      'https://chequeado.com/el-explicador/boleta-unica-que-es-que-pros-y-contras-se-le-atribuyen-y-donde-se-usa/',
    ],
    [
      'Crónica',
      'Rosario, aquella noche que ya fue',
      'Revista Anfibia',
      '8–12',
      'https://www.revistaanfibia.com/rosario-aquella-noche-que-ya-fue/',
    ],
  ],
  [
    [
      'Cuento',
      'La soga',
      'Silvina Ocampo · Ciudad Seva',
      '2–3',
      'https://ciudadseva.com/texto/la-soga/',
    ],
    ['Artículo', 'El mate', 'Argentina.gob.ar', '2–4', 'https://www.argentina.gob.ar/pais/mate'],
    [
      'Transcripción',
      'A seis mil metros de altura',
      'Radio Ambulante',
      '15–20',
      'https://radioambulante.org/transcripcion/a-seis-mil-metros-de-altura-transcripcion',
    ],
  ],
  [
    [
      'Cuento',
      'Postrimerías',
      'Adolfo Bioy Casares · Ciudad Seva',
      '1–2',
      'https://ciudadseva.com/texto/postrimerias/',
    ],
    [
      'Artículo',
      'Día de los Ferrocarriles',
      'Argentina.gob.ar',
      '2–4',
      'https://www.argentina.gob.ar/noticias/30-de-agosto-de-1857-dia-de-los-ferrocarriles',
    ],
    [
      'Artículo',
      'El arte hecho cuerpo',
      'Cenital',
      '6–10',
      'https://cenital.com/el-arte-hecho-cuerpo/',
    ],
  ],
  [
    [
      'Cuento',
      'El loro pelado',
      'Horacio Quiroga · Ciudad Seva',
      '5–7',
      'https://ciudadseva.com/texto/el-loro-pelado/',
    ],
    [
      'Ensayo',
      'Creencias y emociones',
      'El Gato y La Caja',
      '5–8',
      'https://elgatoylacaja.com/libros/pensar-con-otros/tenemos-creencias-y-emocionestenemos-creencias-y-emociones',
    ],
    [
      'Artículo',
      'Astor Piazzolla: el tango como lenguaje universal',
      'Secretaría de Cultura',
      '3–5',
      'https://www.argentina.gob.ar/noticias/astor-piazzolla-el-tango-como-lenguaje-universal',
    ],
  ],
  [
    [
      'Cuento',
      'La voz',
      'Silvina Ocampo · Ciudad Seva',
      '3–5',
      'https://ciudadseva.com/texto/la-voz-ocampo/',
    ],
    [
      'Explicador',
      'Voto afirmativo, en blanco, nulo y recurrido',
      'Chequeado',
      '4–6',
      'https://chequeado.com/el-explicador/elecciones-2025-que-se-considera-voto-afirmativo-en-blanco-nulo-y-recurrido-con-la-boleta-unica-de-papel/',
    ],
    [
      'Crónica',
      'Tony Montana flota en el Paraná',
      'Revista Anfibia',
      '10–15',
      'https://www.revistaanfibia.com/rosario-tony-montana-flota-en-el-parana/',
    ],
  ],
];
export let spanishReadings;
export let spanishReadingStart;
export const readingDayMs = 86_400_000;
export const readingTextLimit = 20_000;
/** @type {typeof import('../compat/runtime-contracts').readingCopy} */
export const readingCopy = {
  en: {
    manage: 'Manage readings',
    add: 'Add reading',
    edit: 'Edit reading',
    pool: 'Readings',
    read: 'Read',
    mark: 'Mark as read',
    unread: 'Mark as unread',
    another: 'Another',
    empty: 'No readings yet.',
    caughtUp: 'You’re caught up.',
    title: 'Title',
    url: 'Web or Obsidian link',
    text: 'Reading text',
    details: 'Source, format, and duration',
    source: 'Source',
    kind: 'Format',
    minutes: 'Approximate minutes',
    remove: 'Remove reading',
    removed: 'Reading deleted.',
    restored: 'Reading restored.',
    save: 'Save',
    open: 'Open reading',
    close: 'Close',
    invalid: 'Enter a title and add reading text or a valid web or Obsidian link.',
  },
  es: {
    manage: 'Editar lecturas',
    add: 'Añadir lectura',
    edit: 'Editar lectura',
    pool: 'Lecturas',
    read: 'Leer',
    mark: 'Marcar como leída',
    unread: 'Marcar como no leída',
    another: 'Otra lectura',
    empty: 'Todavía no hay lecturas.',
    caughtUp: 'Ya leíste todo.',
    title: 'Título',
    url: 'Enlace web o de Obsidian',
    text: 'Texto de la lectura',
    details: 'Fuente, formato y duración',
    source: 'Fuente',
    kind: 'Formato',
    minutes: 'Minutos aproximados',
    remove: 'Eliminar lectura',
    removed: 'Lectura eliminada.',
    restored: 'Lectura restaurada.',
    save: 'Guardar',
    open: 'Abrir lectura',
    close: 'Cerrar',
    invalid: 'Ingresá un título y agregá un texto o un enlace web o de Obsidian válido.',
  },
};
/** @type {typeof import('../compat/runtime-contracts').readingLocale} */
export function readingLocale(areaId) {
  return areaId === 'spanish' ? 'es' : 'en';
}
export function validReadingItem(item) {
  return (
    ['title', 'source', 'kind', 'minutes', 'url'].every((key) => typeof item[key] === 'string') &&
    (!item.url || safePortalLink(item.url)) &&
    (item.text === undefined ||
      (typeof item.text === 'string' && item.text.length <= readingTextLimit)) &&
    Boolean(item.url || item.text?.trim()) &&
    (item.read === undefined || typeof item.read === 'boolean')
  );
}
export function initializeReadingRotations(data) {
  let changed = false;
  for (const area of data.areas)
    for (const card of area.cards) {
      if (card.type !== 'reading' || card.readingPickId !== undefined) continue;
      const { length } = card.items;
      const dayIndex = (Date.parse(day()) - spanishReadingStart) / readingDayMs;
      const index = length
        ? (((dayIndex + ((card.offset ?? 0) % length)) % length) + length) % length
        : 0;
      card.readingPickId = card.items[index]?.id ?? '';
      delete card.offset;
      changed = true;
    }
  return changed;
}
/** @type {typeof import('../compat/runtime-contracts').currentReading} */
export function currentReading(card) {
  return (
    card.items.find((item) => item.id === card.readingPickId && !item.read) ??
    card.items.find((item) => !item.read)
  );
}
export function nextUnreadReading(card, item) {
  const index = card.items.indexOf(item) + 1;
  return (
    card.items.slice(index).find((entry) => !entry.read) ??
    card.items.slice(0, index).find((entry) => !entry.read)
  );
}
export function setReadingRead(card, item, read) {
  const current = currentReading(card);
  item.read = read;
  card.readingPickId =
    (current?.read ? nextUnreadReading(card, current) : (current ?? currentReading(card)))?.id ??
    '';
}
/** @type {typeof import('../compat/runtime-contracts').readingMeta} */
export function readingMeta(item, locale) {
  return [
    item.kind,
    item.source,
    item.minutes && `${item.minutes} ${locale === 'es' ? 'min aprox.' : 'min'}`,
  ]
    .filter(Boolean)
    .join(' · ');
}
export function readingLink(url, label, attributes, className) {
  return `<a class="${className}" href="${esc(url)}" ${attributes} draggable="false" data-no-reorder${new URL(url).protocol === 'obsidian:' ? '' : ' target="_blank" rel="noopener noreferrer"'}>${esc(label)}</a>`;
}
export function readingOpenMarkup(item, label, attributes, className) {
  return item.text
    ? `<button class="${className}" type="button" aria-haspopup="dialog" ${attributes}>${esc(label)}</button>`
    : readingLink(item.url, label, attributes, className);
}
/** @type {typeof import('../compat/runtime-contracts').readingCardAt} */
export function readingCardAt(areaId, cardId) {
  return portalById(areaId)?.cards.find((card) => card.id === cardId && card.type === 'reading');
}
export function removeReading(areaId, cardId, id) {
  const findCard = () => readingCardAt(areaId, cardId);
  const card = findCard();
  const item = card?.items.find((entry) => entry.id === id);
  if (!item) return false;
  const copy = readingCopy[readingLocale(areaId)];
  const pick = currentReading(card);
  const nextId = (pick?.id === id ? nextUnreadReading(card, item) : pick)?.id;
  const updatedPickId = nextId && nextId !== id ? nextId : '';
  const pool = () => document.querySelector('#editor[open] .reading-pool');
  const currentPool = pool();
  return removeListItem(() => findCard()?.items, id, 'Reading', {
    removed: copy.removed,
    restored: copy.restored,
    onRemove() {
      card.readingPickId = updatedPickId;
    },
    onRestore() {
      const restored = findCard();
      if (restored.readingPickId === updatedPickId && pick?.id === id && !item.read) {
        restored.readingPickId = id;
      }
    },
    refresh() {
      render();
      const openPool = pool();
      if (
        currentPool &&
        openPool?.dataset.readingArea === areaId &&
        openPool.dataset.readingCard === cardId
      ) {
        editReadingPool(areaId, findCard());
      }
    },
  });
}
export function renderReadingCard(areaId, card, head) {
  const locale = readingLocale(areaId);
  const copy = readingCopy[locale];
  const item = currentReading(card);
  return `${head()}<div data-react-card="reading" data-owner="${esc(areaId)}" data-card="${esc(card.id)}" style="display: contents"><div class="reading-rotation-content" data-reading-area="${esc(areaId)}" data-reading-card="${esc(card.id)}">
    ${
      item
        ? `<div class="reading-rotation-pick">
      <h3>${esc(item.title)}</h3>
      ${readingMeta(item, locale) ? `<p>${esc(readingMeta(item, locale))}</p>` : ''}
    </div>
    <div class="reading-rotation-actions">
      ${readingOpenMarkup(item, copy.read, `data-reading-action="open" data-reading-item="${esc(item.id)}"`, 'primary')}
      <button type="button" class="text-button" data-reading-action="read" data-reading-item="${esc(item.id)}">${copy.mark}</button>
      ${card.items.filter((item) => !item.read).length > 1 ? `<button type="button" class="text-button" data-reading-action="another">${copy.another}</button>` : ''}
    </div>`
        : `<div class="reading-rotation-empty"><p>${card.items.length ? copy.caughtUp : copy.empty}</p>
      <button type="button" class="text-button" data-reading-action="${card.items.length ? 'manage' : 'add'}">${card.items.length ? copy.manage : copy.add}</button></div>`
    }
  </div></div>`;
}
export function readingDocument(areaId, card, item, fromPool = false) {
  if (
    window.hqBridge?.tryReadingDialog({
      source: {
        ownerId: areaId,
        cardId: card.id,
      },
      kind: 'document',
      itemId: item.id,
      fromPool,
    })
  )
    return;
  if (!comparisonRenderers) return;
  const locale = readingLocale(areaId);
  const copy = readingCopy[locale];
  const meta = readingMeta(item, locale);
  const restoreId = state.restoreId;
  const editor = portalEditor(
    item.title,
    `<div class="reading-document" lang="${locale === 'es' ? 'es-AR' : 'en'}">
    ${meta ? `<p class="reading-document-meta">${esc(meta)}</p>` : ''}
    ${item.text ? `<div class="reading-document-text">${esc(item.text)}</div>` : ''}
    ${item.url ? readingLink(item.url, copy.open, '', 'text-button') : ''}
    <label class="reading-read-control"><input type="checkbox" data-reading-status${item.read ? ' checked' : ''}> ${copy.mark}</label>
  </div>`,
    null,
    undefined,
    {
      secondaryAction: fromPool
        ? `<button type="button" class="text-button" data-return-reading-pool>${copy.pool}</button>`
        : '',
    },
  );
  document.querySelector('#cancel').textContent = copy.close;
  editor.querySelector('[data-reading-status]').addEventListener('change', (event) => {
    const current = restoreId === state.restoreId && readingCardAt(areaId, card.id);
    const entry = current?.items.find((entry) => entry.id === item.id);
    if (!entry) {
      event.target.checked = Boolean(item.read);
      return;
    }
    setReadingRead(current, entry, event.target.checked);
    save();
    render();
  });
  document
    .querySelector('[data-return-reading-pool]')
    ?.addEventListener('click', () => editReadingPool(areaId, card, item.id));
}
export function editReadingPool(areaId, card, focusId) {
  if (
    window.hqBridge?.tryReadingDialog({
      source: {
        ownerId: areaId,
        cardId: card.id,
      },
      kind: 'pool',
      focusId,
    })
  )
    return;
  if (!comparisonRenderers) return;
  const locale = readingLocale(areaId);
  const copy = readingCopy[locale];
  const restoreId = state.restoreId;
  const editor = portalEditor(
    copy.manage,
    `<div class="reading-pool" data-reading-area="${esc(areaId)}" data-reading-card="${esc(card.id)}" lang="${locale === 'es' ? 'es-AR' : 'en'}">
    <div class="reading-pool-head"><span>${esc(portalCardLabel(card))}</span>
      <button type="button" class="text-button" data-edit-reading>+ ${copy.add}</button></div>
    ${
      card.items.length
        ? `<ul>${card.items
            .map((item) => {
              const meta = readingMeta(item, locale);
              return `<li>
        <input type="checkbox" data-pool-read="${esc(item.id)}" aria-label="${esc((item.read ? copy.unread : copy.mark) + ': ' + item.title)}"${item.read ? ' checked' : ''}>
        <span class="reading-pool-entry">
          ${readingOpenMarkup(item, item.title, `data-open-pool-reading="${esc(item.id)}"`, 'reading-pool-title')}
          ${meta ? `<small>${esc(meta)}</small>` : ''}
        </span>
        <button type="button" class="portal-icon-button item-edit-button" data-edit-reading="${esc(item.id)}"
          aria-label="${esc(copy.edit + ': ' + item.title)}" title="${copy.edit}"><span aria-hidden="true">✎</span></button>
      </li>`;
            })
            .join('')}</ul>`
        : `<p class="empty">${copy.empty}</p>`
    }
  </div>`,
    null,
  );
  document.querySelector('#cancel').textContent = copy.close;
  const pool = editor.querySelector('.reading-pool');
  pool.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    const current = restoreId === state.restoreId && readingCardAt(areaId, card.id);
    if (!current) return;
    if (button?.hasAttribute('data-edit-reading')) {
      const item = current.items.find((item) => item.id === button.dataset.editReading);
      if (item || !button.dataset.editReading) editReading(areaId, current, item);
    } else if (button?.dataset.openPoolReading) {
      const item = current.items.find((entry) => entry.id === button.dataset.openPoolReading);
      if (item) readingDocument(areaId, current, item, true);
    }
  });
  pool.addEventListener('change', (event) => {
    const current = restoreId === state.restoreId && readingCardAt(areaId, card.id);
    const item = current?.items.find((item) => item.id === event.target.dataset.poolRead);
    if (!item) return;
    setReadingRead(current, item, event.target.checked);
    event.target.setAttribute(
      'aria-label',
      `${item.read ? copy.unread : copy.mark}: ${item.title}`,
    );
    save();
    render();
  });
  if (focusId)
    [...pool.querySelectorAll('[data-edit-reading]')]
      .find((button) => button.dataset.editReading === focusId)
      ?.focus({
        preventScroll: true,
      });
}
export function editReading(areaId, card, item) {
  if (
    window.hqBridge?.tryReadingDialog({
      source: {
        ownerId: areaId,
        cardId: card.id,
      },
      kind: 'edit',
      itemId: item?.id,
    })
  )
    return;
  if (!comparisonRenderers) return;
  const locale = readingLocale(areaId);
  const copy = readingCopy[locale];
  const restoreId = state.restoreId;
  const currentCard = () =>
    restoreId === state.restoreId ? readingCardAt(areaId, card.id) : undefined;
  const returnToPool = () => {
    const current = currentCard();
    if (current) editReadingPool(areaId, current, item?.id);
    else dialog.close();
  };
  const editor = portalEditor(
    item ? copy.edit : copy.add,
    `<div lang="${locale === 'es' ? 'es-AR' : 'en'}">
    ${field(copy.title, 'readingTitle', item?.title)}
    <label>${copy.url}<input name="readingURL" inputmode="url" maxlength="1500" value="${esc(item?.url)}"></label>
    <label>${copy.text}<textarea name="readingText" maxlength="${readingTextLimit}">${esc(item?.text)}</textarea></label>
    <details class="nyc-edit-details"><summary>${copy.details}</summary>
      ${optionalField(copy.source, 'readingSource', item?.source)}
      ${optionalField(copy.kind, 'readingKind', item?.kind)}
      ${optionalField(copy.minutes, 'readingMinutes', item?.minutes)}
    </details>
    <label class="reading-read-control"><input type="checkbox" name="readingRead"${item?.read ? ' checked' : ''}> ${copy.mark}</label>
  </div>`,
    (fields) => {
      const current = currentCard();
      if (!current) return false;
      const id = commitReadingDraft(
        {
          ownerId: areaId,
          cardId: card.id,
        },
        item?.id,
        {
          title: fields.readingTitle.value,
          url: fields.readingURL.value,
          text: fields.readingText.value,
          source: fields.readingSource.value,
          kind: fields.readingKind.value,
          minutes: fields.readingMinutes.value,
          read: fields.readingRead.checked,
        },
        item?.read,
      );
      if (!id) return false;
      save();
      render();
      editReadingPool(areaId, current, id);
      return false;
    },
    copy.save,
    {
      secondaryAction: `<button type="button" class="text-button" data-return-reading-pool>${copy.pool}</button>
    ${item ? `<button type="button" class="text-button item-remove-action" data-remove-reading>${copy.remove}</button>` : ''}`,
    },
  );
  document.querySelector('[data-return-reading-pool]').addEventListener('click', returnToPool);
  document.querySelector('[data-remove-reading]')?.addEventListener('click', (event) => {
    if (!currentCard()) return;
    returnToPool();
    if (removeReading(areaId, card.id, item.id) && event.detail === 0) {
      document.querySelector('#toast-undo').focus({
        preventScroll: true,
      });
    }
  });
  editor.querySelector('[name="readingTitle"]').focus();
}

// Shared source command for React cards and the temporary vanilla renderer.
/** @type {typeof import('../compat/runtime-contracts').readingCardAction} */
export function readingCardAction(areaId, cardId, action, itemId, owner) {
  const card = readingCardAt(areaId, cardId);
  if (!card) return;
  const item = currentReading(card);
  if (action === 'manage') return editReadingPool(areaId, card);
  if (action === 'add') return editReading(areaId, card);
  if (!item || (itemId && itemId !== item.id)) return;
  if (action === 'open') return readingDocument(areaId, card, item);
  if (action === 'another') card.readingPickId = nextUnreadReading(card, item).id;
  else if (action === 'read') setReadingRead(card, item, true);
  else return;
  save();
  render();
  const refreshed = [...document.querySelectorAll('[data-reading-card]')].find(
    (element) =>
      element.dataset.readingArea === areaId &&
      element.dataset.readingCard === cardId &&
      element.closest('[data-dashboard-pin]')?.dataset.dashboardPin === owner,
  );
  (
    refreshed?.querySelector(`[data-reading-action="${action}"]`) ??
    refreshed?.querySelector('[data-reading-action]')
  )?.focus({
    preventScroll: true,
  });
}
export function validRoutineReading(item) {
  const rotation = item.readingRotation;
  const pick = item.routineReadingPick;
  if (rotation === undefined) return pick === undefined;
  return Boolean(
    rotation &&
    typeof rotation.areaId === 'string' &&
    rotation.areaId &&
    typeof rotation.cardId === 'string' &&
    rotation.cardId &&
    (pick === undefined ||
      (pick && nycValidDate(pick.date) && typeof pick.itemId === 'string' && pick.itemId)),
  );
}
export function readingRotationOptions() {
  return workspaceCardBoards().flatMap(({ board, id, label }) => {
    const rotations = board.cards
      .filter((card) => card.type === 'reading')
      .map((card) => ({
        value: JSON.stringify([id, card.id]),
        areaId: id,
        cardId: card.id,
        title: portalCardLabel(card),
      }));
    return rotations.length
      ? [
          {
            name: label,
            rotations,
          },
        ]
      : [];
  });
}
export function routineReadingField(item, groups) {
  if (!groups.length && !item.readingRotation) return '';
  const { areaId, cardId } = item.readingRotation ?? {};
  const selected = item.readingRotation ? JSON.stringify([areaId, cardId]) : '';
  const unavailable =
    selected &&
    !groups.some((group) => group.rotations.some((rotation) => rotation.value === selected));
  return `<label>Reading rotation<select name="readingRotation">
    <option value="">None</option>
    ${unavailable ? `<option value="${esc(selected)}" selected>Unavailable collection</option>` : ''}
    ${groups.map((group) => `<optgroup label="${esc(group.name)}">${group.rotations.map((rotation) => `<option value="${esc(rotation.value)}"${rotation.value === selected ? ' selected' : ''}>${esc(rotation.title)}</option>`).join('')}</optgroup>`).join('')}
  </select></label>`;
}
export function routineReading(item, date) {
  const { areaId, cardId } = item.readingRotation;
  const card = readingCardAt(areaId, cardId);
  const pick = item.routineReadingPick;
  const reading =
    pick?.date === date
      ? card?.items.find((entry) => entry.id === pick.itemId)
      : card && currentReading(card);
  return {
    card,
    reading,
    areaId,
  };
}
export function completeRoutineReading(item, date) {
  const { card, reading } = routineReading(item, date);
  if (!reading) return;
  item.routineReadingPick = {
    date,
    itemId: reading.id,
  };
  setReadingRead(card, reading, true);
}
export function routineReadingView(item, date) {
  if (!item.readingRotation || !actionOccurs(item, 'routine', date)) return null;
  const { card, reading } = routineReading(item, date);
  if (!reading)
    return {
      status: !card
        ? 'Reading rotation unavailable'
        : item.routineReadingPick?.date === date
          ? 'Reading unavailable'
          : card.items.length
            ? 'Caught up'
            : 'No readings yet',
    };
  return {
    itemId: reading.id,
    title: reading.title,
    hasText: Boolean(reading.text),
    url: reading.url,
  };
}
export function routineReadingMarkup(item, areaId, cardId, date) {
  const view = routineReadingView(item, date);
  if (!view) return '';
  if ('status' in view) return `<small class="routine-reading-status">${esc(view.status)}</small>`;
  const attrs = `data-routine-reading data-area="${esc(areaId)}" data-card="${esc(cardId)}"
    data-id="${esc(item.id)}" data-date="${esc(date)}" data-reading-item="${esc(view.itemId)}"`;
  return `<div class="task-links">${readingOpenMarkup(
    {
      text: view.hasText,
      url: view.url,
    },
    view.title,
    attrs,
    'routine-reading-link',
  )}</div>`;
}
let initialized = false;
export function initializeSpanishReadingModule() {
  if (initialized) return;
  initialized = true;
  spanishReadings = spanishReadingRounds.flat();
  spanishReadingStart = Date.parse('2026-11-29');
  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-react-owned]')) return;
    const button = event.target.closest('button[data-reading-action]');
    const rotation = button?.closest('[data-reading-card]');
    if (!rotation) return;
    readingCardAction(
      rotation.dataset.readingArea,
      rotation.dataset.readingCard,
      button.dataset.readingAction,
      button.dataset.readingItem,
      rotation.closest('[data-dashboard-pin]')?.dataset.dashboardPin,
    );
  });
  document.addEventListener('click', (event) => {
    const control = event.target.closest('[data-routine-reading]');
    if (!control || dialog.open) return;
    const { area, card, id, date, readingItem } = control.dataset;
    const step = collection('routine', area, card)?.find((item) => item.id === id);
    if (!step?.readingRotation || !actionOccurs(step, 'routine', date))
      return event.preventDefault();
    const { card: rotation, reading, areaId } = routineReading(step, date);
    if (!reading || reading.id !== readingItem) {
      event.preventDefault();
      render();
      return;
    }
    if (step.routineReadingPick?.date !== date) {
      step.routineReadingPick = {
        date,
        itemId: reading.id,
      };
      save();
    }
    if (reading.text) readingDocument(areaId, rotation, reading);
  });
}
