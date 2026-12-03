import { appearance, applyAppearance, saveAppearance, themePalettes } from './account.js';
import { cacheActionRowProjection } from './action-row.js';
import { state } from './app.js';
import { gridSpacingOptions, previewGridSpacing, validGridSpacing } from './card-layout.js';
export function appearanceSpacingDraft(portalId, gridSpacing, override) {
  const gridSpacingOverrides = portalId
    ? {
        ...state.preferences.gridSpacingOverrides,
        [portalId]: override,
      }
    : {
        ...state.preferences.gridSpacingOverrides,
      };
  if (portalId && !validGridSpacing(override)) delete gridSpacingOverrides[portalId];
  return {
    gridSpacing,
    gridSpacingOverrides,
  };
}
/** @type {typeof import('../compat/runtime-contracts').createAppearanceSession} */
export function createAppearanceSession(renderer, opener) {
  const modal = document.querySelector('#appearance-dialog'),
    restoreId = state.restoreId;
  const portalId = document.querySelector('#main .portal-grid[data-reorder-open-slots]')?.dataset
    .reorderPortal;
  const opening = cacheActionRowProjection(new Map(), 'opening', {
    initial: {
      ...appearance,
      gridSpacing: state.preferences.gridSpacing ?? 'standard',
      pageGridSpacing: portalId ? (state.preferences.gridSpacingOverrides?.[portalId] ?? '') : '',
    },
    portalId,
    palettes: Object.entries(themePalettes).map(([id, [name, description]]) => ({
      id,
      name,
      description,
    })),
    spacing: Object.entries(gridSpacingOptions).map(([id, label]) => ({
      id,
      label,
    })),
  });
  let active = true;
  const valid = (draft) =>
    active &&
    modal.open &&
    state.restoreId === restoreId &&
    Object.hasOwn(themePalettes, draft.palette) &&
    ['light', 'dark'].includes(draft.mode) &&
    validGridSpacing(draft.gridSpacing) &&
    (!draft.pageGridSpacing || validGridSpacing(draft.pageGridSpacing));
  const session = {
    opening,
    preview(draft) {
      if (!valid(draft)) return;
      applyAppearance({
        palette: draft.palette,
        mode: draft.mode,
      });
      previewGridSpacing(
        appearanceSpacingDraft(portalId, draft.gridSpacing, draft.pageGridSpacing),
      );
    },
    commit(draft) {
      if (!valid(draft)) return false;
      Object.assign(
        state.preferences,
        appearanceSpacingDraft(portalId, draft.gridSpacing, draft.pageGridSpacing),
      );
      saveAppearance({
        palette: draft.palette,
        mode: draft.mode,
      });
      previewGridSpacing(state.preferences);
      active = false;
      return true;
    },
    close() {
      modal.close();
    },
    invalidate() {
      active = false;
      applyAppearance(appearance);
      previewGridSpacing(state.preferences);
    },
  };
  modal.onclose = () => {
    if (modal.open) return;
    window.hqBridge?.closeAppearanceView();
    applyAppearance(appearance);
    previewGridSpacing(state.preferences);
    opener?.focus({
      preventScroll: true,
    });
  };
  renderer.mount(modal, session);
  modal.showModal();
  modal.querySelector('[name="palette"]:checked').focus();
  return session;
}
let initialized = false;
export function initializeAppearanceViewModule() {
  if (initialized) return;
  initialized = true;
}
