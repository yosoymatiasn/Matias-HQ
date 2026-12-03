import { checkInChoices, checkInSelection, validCheckInIds } from '../domain/check-ins';
import { cacheActionRowProjection } from './action-row.js';
import { dialog, state } from './app.js';
import { describeUpcomingSettings } from './card-settings.js';
import { isPersonPortal } from './people.js';
import {
  canSpanColumns,
  makePortalCard,
  portalById,
  portalCardChoices,
  portalCardTints,
  portalEditor,
  supportsCardWidth,
  validCardWidth,
} from './portal-cards.js';
import { activePortalTab, portalCardTabs } from './portal-tabs.js';
import {
  defaultUpcomingSettings,
  projectUpcomingSettings,
  upcomingSettingsFromSources,
  validUpcomingSettings,
} from './upcoming.js';
export // One creation transaction for both renderers. The native dialog owns save/close/render.
function commitPortalCardCreation(portalId, draft) {
  const owner = portalById(portalId);
  if (!owner || !portalCardChoices(owner, portalId).some(([type]) => type === draft.type))
    return false;
  const checkIns = draft.type === 'check-ins';
  const next = makePortalCard(checkIns ? 'notes' : draft.type, draft.title.trim());
  if (next.type === 'reading') next.readingPickId = '';
  if (supportsCardWidth(next) && draft.width !== undefined) {
    if (!validCardWidth(next, draft.width)) return false;
    next.width = draft.width;
  }
  if (next.type === 'upcoming') {
    if (!validUpcomingSettings(draft.upcoming)) return false;
    next.upcoming = structuredClone(draft.upcoming);
  }
  if (checkIns) {
    if (!validCheckInIds(draft.checkInIds)) return false;
    next.checkInIds = checkInSelection(state.dailyInputs, [], draft.checkInIds);
  }
  if (Object.hasOwn(portalCardTints, draft.tint)) next.tint = draft.tint;
  if (draft.tab !== undefined) next.tabId = draft.tab;
  owner.cards.push(next);
  return true;
}
/** @type {typeof import('../compat/runtime-contracts').createCardCreationSession} */
export function createCardCreationSession(portalId, renderer) {
  const owner = portalById(portalId);
  if (!owner) return;
  const restoreId = state.restoreId;
  const tabs = isPersonPortal(owner) ? [] : portalCardTabs(owner);
  const opening = cacheActionRowProjection(new Map(), 'opening', {
    choices: portalCardChoices(owner, portalId).map(([value, label]) => ({
      value,
      label,
      width: supportsCardWidth({
        type: value,
      }),
      wide: canSpanColumns({
        type: value,
      }),
    })),
    colors: Object.entries(portalCardTints).map(([value, label]) => ({
      value,
      label,
    })),
    tabs: tabs.map((tab) => ({
      value: tab.id,
      label: tab.title,
    })),
    selectedTab: tabs.length ? (activePortalTab(owner)?.id ?? tabs[0].id) : undefined,
    upcoming: projectUpcomingSettings(defaultUpcomingSettings(portalId)),
    checkInOptions: checkInChoices(state.dailyInputs),
  });
  let submit;
  const replacing = dialog.open;
  const fields = portalEditor('Add a card', '', () => submit?.() ?? false, 'Add card');
  let active = true;
  const session = {
    opening,
    describeUpcoming: (sources, days) => describeUpcomingSettings(sources, portalId, days),
    create(draft) {
      if (!active || !dialog.open || state.restoreId !== restoreId || !portalById(portalId))
        return false;
      const upcoming =
        draft.type === 'upcoming'
          ? upcomingSettingsFromSources(draft.sources, draft.days)
          : undefined;
      if (draft.type === 'upcoming' && !upcoming) return false;
      if (
        !commitPortalCardCreation(portalId, {
          ...draft,
          upcoming,
        })
      )
        return false;
      active = false;
      return true;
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
      submit: document.querySelector('#edit-form [type="submit"]'),
    },
    session,
  );
  if (replacing) fields.querySelector('select')?.focus();
  return session;
}
