import { cacheActionRowProjection } from './action-row.js';
import { confirmHqAction, dialog, render, save, state, uid } from './app.js';
import { removeCardGridSlot } from './card-layout.js';
import { linkVisualFromDraft, validLinkLayout } from './link-visuals.js';
import { hqMediaAsset } from './media.js';
import { nycEntries, nycFilters, nycUnsorted } from './nyc.js';
import { finishLiveCardSettings, liveCardEditor, portalEditor } from './portal-cards.js';
export // Shared category writes; the existing live editor retains save and grouped Undo.
function commitNycCategory(draft) {
  const name = draft.name.trim();
  if (!name || !validLinkLayout(draft.layout)) return false;
  state.nycCategories.push({
    id: uid(),
    name,
    linkLayout: draft.layout,
    visual: linkVisualFromDraft(draft.icon, draft.mediaId),
  });
  nycFilters.clear();
  return true;
}
export async function removeNycCategory(id, valid = () => true) {
  const workspace = state,
    finish = finishLiveCardSettings;
  if (
    !valid() ||
    !state.nycCategories.some((c) => c.id === id) ||
    !(await confirmHqAction('Remove this category and move its links to Unsorted?'))
  )
    return false;
  if (
    !valid() ||
    !dialog.open ||
    state !== workspace ||
    finishLiveCardSettings !== finish ||
    !state.nycCategories.some((c) => c.id === id)
  )
    return false;
  for (const entry of [...nycEntries(), ...(state.nycArchive ?? [])]) {
    if (entry.section === id) entry.section = nycUnsorted.id;
  }
  state.nycCategories = state.nycCategories.filter((c) => c.id !== id);
  removeCardGridSlot(state.nycLayout, id);
  save();
  dialog.close();
  render();
  return true;
}
/** @type {typeof import('../compat/runtime-contracts').createNycCategorySession} */
export function createNycCategorySession(id, opener, renderer) {
  const current = () => state.nycCategories.find((c) => c.id === id);
  const category = current();
  if (id && !category) return;
  const restoreId = state.restoreId;
  const opening = cacheActionRowProjection(new Map(), 'opening', {
    editing: Boolean(category),
    customVisual: Boolean(category?.visual),
    initial: {
      name: category?.name ?? '',
      layout: category?.linkLayout ?? 'list',
      icon: category?.visual?.icon ?? '',
      mediaId: hqMediaAsset(category?.visual?.mediaId)?.id ?? '',
    },
    media: (state.media ?? []).map((photo, i) => ({
      value: photo.id,
      label: photo.title || `Photo ${i + 1}`,
    })),
  });
  let submit;
  const replacing = dialog.open;
  const live = category
    ? liveCardEditor('Category settings', '', current, {
        opener,
      })
    : undefined;
  const fields =
    live?.editor ?? portalEditor('Add category', '', () => submit?.() ?? false, 'Add category');
  let active = true,
    removing = false;
  const valid = () =>
    active &&
    dialog.open &&
    state.restoreId === restoreId &&
    (!id || (Boolean(current()) && live.isCurrent()));
  const session = {
    opening,
    changeName(raw) {
      const name = raw.trim();
      if (!valid() || removing || !live || !name) return;
      live.apply({
        name,
      });
    },
    resetName() {
      return current()?.name ?? opening.initial.name;
    },
    changeLayout(layout) {
      if (valid() && !removing && live && validLinkLayout(layout))
        live.apply({
          linkLayout: layout,
        });
    },
    changeVisual(icon, mediaId) {
      if (valid() && !removing && live)
        live.apply({
          visual: linkVisualFromDraft(icon, mediaId),
        });
    },
    commit(draft) {
      if (!valid() || live || !commitNycCategory(draft)) return false;
      active = false;
      return true;
    },
    async remove() {
      if (!valid() || !id || removing) return false;
      removing = true;
      try {
        return await removeNycCategory(id, valid);
      } finally {
        removing = false;
      }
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
  if (replacing && !live) fields.querySelector('input')?.focus();
  return session;
}
let initialized = false;
export function initializeNycCategoryModule() {
  if (initialized) return;
  initialized = true;
}
