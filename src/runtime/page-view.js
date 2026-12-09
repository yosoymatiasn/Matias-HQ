import { currentRoute } from '../app/navigation';
import { projectNycPage } from './nyc-page.js';
import { NYC_ROUTE } from './nyc.js';
import { dashboardClockLabel, dashboardDateLabel, dashboardDateParts } from './account.js';
import { day, state } from './app.js';
import { edit } from './editor-routing.js';
import { projectCardBoard } from './card-board.js';
import { gridSpacingFor } from './card-layout.js';
import { createTopBarSnapshot, readPortalTabsSnapshot } from './page-chrome.js';
import {
  currentPerson,
  isPeopleDirectoryRoute,
  peopleDirectoryURL,
  personMetadata,
  personURL,
} from './people.js';
import { isPeopleDirectoryStore } from '../domain/people-routes';
import { PINBOARD_ROUTE } from './pinboard.js';
import { DASHBOARD_PORTAL_ID } from './portal-cards.js';
import { currentWeatherLocation } from './weather.js';
import { dashboardGreetingView } from '../domain/dashboard-greeting';

/** @returns {import('../state/page-view').PageView | null} */
export function projectPageView(context) {
  const now = new Date(),
    date = dashboardDateLabel(now);
  const directory = isPeopleDirectoryRoute();
  const ownerId = context.nyc
    ? NYC_ROUTE
    : context.home
      ? DASHBOARD_PORTAL_ID
      : context.personId
        ? personURL(context.personId)
        : context.id;
  const board = directory || context.nyc || context.help ? null : projectCardBoard(ownerId, now);
  if (!directory && !context.nyc && !context.help && !board) return null;
  const person = currentPerson();
  const people =
    directory || (person && personMetadata(person).length)
      ? Object.freeze({
          kind: directory ? 'directory' : 'profile',
          personId: context.personId,
          areaId: directory && currentRoute() !== peopleDirectoryURL ? context.id : undefined,
          restoreId: state.restoreId,
        })
      : undefined;
  return Object.freeze({
    target: Object.freeze({ route: currentRoute(), restoreId: state.restoreId }),
    topBar: createTopBarSnapshot({
      title: context.title ?? '',
      date,
      dashboard: context.home,
      areaPage: context.areaPage,
      personId: context.personId ?? '',
    }),
    dashboardHeader: context.home
      ? Object.freeze({
          date,
          dateTime: day(now),
          ...dashboardDateParts(now),
          clock: dashboardClockLabel(now),
          clockTime: now.toTimeString().slice(0, 5),
          city: currentWeatherLocation()?.name ?? '',
          weatherVisible: false,
          symbol: '',
          temperature: '',
          summary: '',
        })
      : undefined,
    nyc: context.nyc ? projectNycPage(now) : undefined,
    help: context.help,
    hero: context.home
      ? Object.freeze({
          greeting: dashboardGreetingView(now, state.preferences.displayName),
          weatherNote: '',
          starting:
            !state.areas.some((area) => !isPeopleDirectoryStore(area)) &&
            !state.dashboard.cards.length,
        })
      : undefined,
    tabs: context.areaPage ? readPortalTabsSnapshot(context.id) : null,
    people,
    board,
    boardClass:
      'portal-grid' +
      (context.home ? ' dashboard-board' : context.id === PINBOARD_ROUTE ? ' pinboard-grid' : ''),
    spacing: gridSpacingFor(ownerId, state.preferences),
  });
}
/** @type {import('../state/contracts').HqBridge['openPageEditor']} */
export function openPageEditor(target, action, opener) {
  if (target.restoreId !== state.restoreId || target.route !== currentRoute()) return;
  if (
    action === 'new-card' ||
    action === 'new-area' ||
    ((action === 'nyc' || action === 'new-nyc-category') && currentRoute() === NYC_ROUTE)
  )
    edit(action, undefined, undefined, undefined, opener);
}
