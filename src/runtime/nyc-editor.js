import { cacheActionRowProjection } from './action-row.js';
import { dialog, state, uid } from './app.js';
import { linkVisualFromDraft } from './link-visuals.js';
import { hqMediaAsset } from './media.js';
import { normalizeNycSchedules } from './nyc-schedules.js';
import {
  archiveNycLink,
  nycEntries,
  nycFlagLabels,
  nycURL,
  nycUnsorted,
  storeNycLink,
} from './nyc.js';
import { portalEditor } from './portal-cards.js';
export // Both renderers use the same URL/schedule validation and existing archive/store transactions.
function commitNycLink(id, draft) {
  const current = id ? nycEntries().find((e) => e.id === id) : undefined;
  if (
    (id && !current) ||
    (draft.section !== nycUnsorted.id && !state.nycCategories.some((c) => c.id === draft.section))
  )
    return {
      ok: false,
      field: 'source',
    };
  const url = nycURL(draft.url);
  if (!url)
    return {
      ok: false,
      field: 'url',
      error: 'Enter a valid web address.',
    };
  const { schedules, error } = normalizeNycSchedules(draft.schedules);
  if (error)
    return {
      ok: false,
      field: 'schedule',
      error,
    };
  storeNycLink({
    ...current,
    id: id ?? uid(),
    schedules,
    visual:
      draft.icon === undefined
        ? current?.visual
        : linkVisualFromDraft(draft.icon, draft.mediaId, draft.hideFavicon),
    url: url.href,
    name: draft.name.trim() || url.hostname.replace(/^www\./, ''),
    section: draft.section,
    note: draft.note.trim(),
    neighborhood: draft.neighborhood.trim(),
    tags: draft.tags.trim(),
    flags: Object.keys(nycFlagLabels).filter((flag) => draft.flags.includes(flag)),
  });
  return {
    ok: true,
  };
}
export function archiveNycFromEditor(id, keyboard) {
  dialog.close();
  const removed = archiveNycLink(id);
  if (removed && keyboard)
    document.querySelector('#toast-undo').focus({
      preventScroll: true,
    });
  return removed;
}
/** @type {typeof import('../compat/runtime-contracts').createNycEditorSession} */
export function createNycEditorSession(id, categoryId, renderer) {
  const entry = id ? nycEntries().find((e) => e.id === id) : undefined;
  if (id && !entry) return;
  const restoreId = state.restoreId;
  const categories = [nycUnsorted, ...state.nycCategories].map((c) => ({
    value: c.id,
    label: c.name,
  }));
  const section = entry?.section ?? categoryId ?? nycUnsorted.id;
  const opening = cacheActionRowProjection(new Map(), 'opening', {
    editing: Boolean(entry),
    customVisual: Boolean(entry?.visual),
    categories,
    flags: Object.entries(nycFlagLabels).map(([value, label]) => ({
      value,
      label,
    })),
    media: (state.media ?? []).map((p, i) => ({
      value: p.id,
      label: p.title || `Photo ${i + 1}`,
    })),
    initial: {
      url: entry?.url ?? '',
      name: entry?.name ?? '',
      section: categories.some((c) => c.value === section) ? section : nycUnsorted.id,
      note: entry?.note ?? '',
      neighborhood: entry?.neighborhood ?? '',
      tags: entry?.tags ?? '',
      flags: [...(entry?.flags ?? [])],
      schedules: (entry?.schedules ?? []).map((s) => ({
        ...s,
        ...(s.days
          ? {
              days: [...s.days],
            }
          : {}),
      })),
      icon: entry?.visual?.icon ?? '',
      mediaId: hqMediaAsset(entry?.visual?.mediaId)?.id ?? '',
      hideFavicon: Boolean(entry?.visual?.hideFavicon),
    },
  });
  let submit;
  const replacing = dialog.open;
  const fields = portalEditor(
    entry ? 'Edit link' : 'Add link',
    '',
    () => submit?.() ?? false,
    entry ? 'Save changes' : 'Save link',
  );
  let active = true;
  const valid = () =>
    active &&
    dialog.open &&
    state.restoreId === restoreId &&
    (!id || nycEntries().some((e) => e.id === id));
  const session = {
    opening,
    commit(draft) {
      if (!valid())
        return {
          ok: false,
          field: 'source',
        };
      const result = commitNycLink(id, draft);
      if (result.ok) active = false;
      return result;
    },
    archive(keyboard) {
      if (!valid() || !id) return false;
      active = false;
      return archiveNycFromEditor(id, keyboard);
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
  if (replacing || !entry) fields.querySelector('[name="url"]')?.focus();
  return session;
}
let initialized = false;
export function initializeNycEditorModule() {
  if (initialized) return;
  initialized = true;
}
