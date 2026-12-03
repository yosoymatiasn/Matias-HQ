import { cacheActionRowProjection } from './action-row.js';
import { dialog, render, save, state, toast, uid } from './app.js';
import { safePortalLink } from './obsidian-references.js';
import { portalCardLabel, portalEditor } from './portal-cards.js';
import {
  editReading,
  editReadingPool,
  readingCardAt,
  readingCopy,
  readingDocument,
  readingLocale,
  readingMeta,
  readingTextLimit,
  removeReading,
  setReadingRead,
} from './spanish-reading.js';
export // Dialog projections and commands; Reading progress/selection and undo remain shared.
function readingDialogItem(item, locale) {
  return {
    id: item.id,
    title: item.title,
    meta: readingMeta(item, locale),
    url: item.url,
    external: Boolean(item.url && new URL(item.url).protocol !== 'obsidian:'),
    hasText: Boolean(item.text),
    read: Boolean(item.read),
  };
}
export function commitReadingDraft(source, id, draft, previousRead) {
  const copy = readingCopy[readingLocale(source.ownerId)];
  const title = draft.title.trim(),
    url = draft.url.trim(),
    text = draft.text.trim();
  if (
    !title ||
    (!url && !text) ||
    (url && !safePortalLink(url)) ||
    text.length > readingTextLimit
  ) {
    toast(copy.invalid);
    return null;
  }
  const current = readingCardAt(source.ownerId, source.cardId);
  if (!current) return null;
  const entry = id
    ? current.items.find((item) => item.id === id)
    : {
        id: uid(),
      };
  if (!entry) return null;
  Object.assign(entry, {
    title,
    url,
    text,
    source: draft.source.trim(),
    kind: draft.kind.trim(),
    minutes: draft.minutes.trim(),
  });
  if (!id) current.items.push(entry);
  if (!id || Boolean(previousRead) !== draft.read) setReadingRead(current, entry, draft.read);
  return entry.id;
}
/** @type {typeof import('../compat/runtime-contracts').createReadingDialogSession} */
export function createReadingDialogSession(request, renderer) {
  const { source, kind, itemId, fromPool, focusId } = request;
  const card = readingCardAt(source.ownerId, source.cardId);
  const item = itemId && card?.items.find((item) => item.id === itemId);
  if (!card || (itemId && !item) || (kind === 'document' && !item)) return;
  const restoreId = state.restoreId,
    locale = readingLocale(source.ownerId),
    copy = readingCopy[locale];
  const opening = cacheActionRowProjection(new Map(), 'opening', {
    source: {
      ...source,
    },
    lang: locale === 'es' ? 'es-AR' : 'en',
    copy: {
      ...copy,
    },
    kind,
    ...(kind === 'pool'
      ? {
          title: portalCardLabel(card),
          items: card.items.map((item) => readingDialogItem(item, locale)),
        }
      : kind === 'document'
        ? {
            item: {
              ...readingDialogItem(item, locale),
              text: item.text ?? '',
            },
            fromPool: Boolean(fromPool),
          }
        : {
            itemId,
            initial: {
              title: item?.title ?? '',
              url: item?.url ?? '',
              text: item?.text ?? '',
              source: item?.source ?? '',
              kind: item?.kind ?? '',
              minutes: item?.minutes ?? '',
              read: Boolean(item?.read),
            },
            textLimit: readingTextLimit,
          }),
  });
  let submit;
  const replacing = dialog.open;
  const fields = portalEditor(
    kind === 'pool' ? copy.manage : kind === 'document' ? item.title : item ? copy.edit : copy.add,
    '',
    kind === 'edit'
      ? () => {
          submit?.();
          return false;
        }
      : null,
    kind === 'edit' ? copy.save : undefined,
  );
  if (kind !== 'edit') document.querySelector('#cancel').textContent = copy.close;
  let active = true;
  const current = () =>
    active && dialog.open && state.restoreId === restoreId
      ? readingCardAt(opening.source.ownerId, opening.source.cardId)
      : undefined;
  const session = {
    opening,
    toggle(id, read) {
      const card = current();
      const entry = card?.items.find((item) => item.id === id);
      if (!entry || kind === 'edit' || (kind === 'document' && id !== itemId)) return false;
      setReadingRead(card, entry, read);
      save();
      render();
      return true;
    },
    edit(id) {
      const card = current();
      if (!card || kind !== 'pool') return;
      const entry = id && card.items.find((item) => item.id === id);
      if (id && !entry) return;
      editReading(opening.source.ownerId, card, entry || undefined);
    },
    open(id) {
      const card = current();
      const entry = card?.items.find((item) => item.id === id);
      if (card && entry && kind === 'pool')
        readingDocument(opening.source.ownerId, card, entry, true);
    },
    back() {
      if (!active) return;
      const card = current();
      if (card) editReadingPool(opening.source.ownerId, card, itemId);
      else session.close();
    },
    commit(draft) {
      const card = current();
      if (!card || kind !== 'edit') return false;
      const id = commitReadingDraft(opening.source, itemId, draft, item?.read);
      if (!id) return false;
      save();
      render();
      editReadingPool(opening.source.ownerId, card, id);
      return true;
    },
    remove(keyboard) {
      const card = current();
      if (!card || kind !== 'edit' || !itemId || !card.items.some((item) => item.id === itemId))
        return false;
      editReadingPool(opening.source.ownerId, card, itemId);
      const removed = removeReading(opening.source.ownerId, opening.source.cardId, itemId);
      if (removed && keyboard)
        document.querySelector('#toast-undo').focus({
          preventScroll: true,
        });
      return removed;
    },
    close() {
      if (active) {
        active = false;
        dialog.close();
      }
    },
    invalidate() {
      active = false;
    },
  };
  submit = renderer.mount(
    {
      fields,
      secondary: document.querySelector('#edit-secondary-action'),
    },
    session,
  );
  if (kind === 'edit') fields.querySelector('[name="readingTitle"]').focus();
  else {
    if (replacing) fields.querySelector('input, button, select, textarea')?.focus();
    if (kind === 'pool' && focusId)
      [...fields.querySelectorAll('[data-edit-reading]')]
        .find((button) => button.dataset.editReading === focusId)
        ?.focus({
          preventScroll: true,
        });
  }
  return session;
}
let initialized = false;
export function initializeReadingDialogModule() {
  if (initialized) return;
  initialized = true;
}
