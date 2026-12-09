import { currentRoute, routeHref } from '../app/navigation';
import { comparisonRenderers } from '../compat/rendering-mode';
import { backupsHelpRoute, helpLandingRoute } from '../domain/help-routes';
import { peopleDirectoryURL } from '../domain/people-routes';
import { hqBeta } from '../domain/release-mode';
import { dashboardGreeting } from '../domain/dashboard-greeting';
import { day, refreshTimeSensitiveContent, save, state, storageOK } from './app.js';
import { esc } from './html.js';
import { displayNameLimit, normalizeDisplayName, sidebarHomeLabel } from '../domain/display-name';
import { appearanceSpacingDraft } from './appearance-view.js';
import { gridSpacingOptions, previewGridSpacing } from './card-layout.js';
import { profileAvatarMarkup, profileAvatarPhoto } from './profile.js';
import { currentWeatherLocation } from './weather.js';
export const THEME_KEY = 'personal-hq-theme';
export const themePalettes = {
  cafe: ['Café', 'Cream and espresso'],
  forest: ['Forest', 'Moss and brass'],
  harbor: ['Harbor', 'Sea glass and sand'],
  orbit: ['Orbit', 'Cobalt and cyan'],
  dusk: ['Dusk', 'Plum and rose'],
  graphite: ['Graphite', 'Ink and ochre'],
};
export function readAppearance(value) {
  if (value === 'light' || value === 'dark')
    return {
      palette: 'forest',
      mode: value,
    };
  try {
    const saved = JSON.parse(value);
    return {
      palette: Object.hasOwn(themePalettes, saved?.palette) ? saved.palette : 'forest',
      mode: saved?.mode === 'dark' ? 'dark' : 'light',
    };
  } catch {
    return {
      palette: 'forest',
      mode: 'light',
    };
  }
}
export let appearance;
export function applyAppearance({ palette, mode }) {
  const root = document.documentElement;
  root.dataset.palette = palette;
  root.dataset.theme = mode;
  if (document.readyState !== 'loading') {
    const background = getComputedStyle(root).getPropertyValue('--bg').trim();
    if (background)
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background);
  }
}
export function saveAppearance(next) {
  state.preferences.appearance = appearance = next;
  save();
  applyAppearance(next);
}
export function refreshNativeSidebarHomeLabel() {
  if (!comparisonRenderers) return;
  const link = document.querySelector('#sidebar:not([data-react-sidebar]) .brand');
  if (!link) return;
  const label = sidebarHomeLabel(state.preferences.displayName);
  if (link.textContent !== label) link.textContent = label;
  if (link.title !== label) link.title = label;
}
export function setDisplayName(value) {
  const name = normalizeDisplayName(value);
  if (
    name === state.preferences.displayName ||
    (!name && state.preferences.displayName === undefined)
  )
    return;
  if (name) state.preferences.displayName = name;
  else delete state.preferences.displayName;
  save();
  refreshNativeSidebarHomeLabel();
  refreshTimeSensitiveContent();
}
export function openDisplayName(opener) {
  const dialog = document.querySelector('#display-name-dialog');
  if (dialog.open) return;
  const form = dialog.querySelector('form');
  const input = form.elements.displayName;
  const restoreId = state.restoreId;
  input.maxLength = displayNameLimit;
  input.value = normalizeDisplayName(state.preferences.displayName);
  form.querySelector('[data-cancel-display-name]').onclick = () => dialog.close();
  form.onsubmit = () => {
    if (state.restoreId !== restoreId) return;
    setDisplayName(input.value);
  };
  dialog.onclose = () => {
    const target = opener?.isConnected ? opener : document.querySelector('#account-menu summary');
    target?.focus({ preventScroll: true });
  };
  dialog.showModal();
  input.focus();
}
export function openAppearance(opener) {
  const dialog = document.querySelector('#appearance-dialog');
  if (dialog.open) return;
  if (window.hqBridge?.tryAppearance(opener)) return;
  if (!comparisonRenderers) return;
  const form = dialog.querySelector('form');
  const portalId = document.querySelector('#main .portal-grid[data-reorder-open-slots]')?.dataset
    .reorderPortal;
  const { gridSpacing = 'standard', gridSpacingOverrides = {} } = state.preferences;
  const selectedOverride =
    portalId && Object.hasOwn(gridSpacingOverrides, portalId) ? gridSpacingOverrides[portalId] : '';
  const spacingChoices = (active) =>
    Object.entries(gridSpacingOptions)
      .map(
        ([id, label]) =>
          `<option value="${id}"${id === active ? ' selected' : ''}>${label}</option>`,
      )
      .join('');
  const radio = (name, value, active) =>
    `<input type="radio" name="${name}" value="${value}"${value === active ? ' checked' : ''}>`;
  form.querySelector('[data-appearance-fields]').innerHTML = `
    <fieldset class="appearance-palettes">
      <legend class="visually-hidden">Palette</legend>
      ${Object.entries(themePalettes)
        .map(
          ([id, [name, description]]) => `<label class="appearance-palette">
        ${radio('palette', id, appearance.palette)}
        <span class="appearance-palette-card">
          <span class="appearance-samples" aria-hidden="true">
            <span class="appearance-sample" data-palette="${id}" data-theme="light"><span></span></span>
            <span class="appearance-sample" data-palette="${id}" data-theme="dark"><span></span></span>
          </span>
          <span class="appearance-palette-label"><strong>${name}</strong><small>${description}</small></span>
        </span>
      </label>`,
        )
        .join('')}
    </fieldset>
    <fieldset class="appearance-modes">
      <legend class="visually-hidden">Mode</legend>
      <label>${radio('mode', 'light', appearance.mode)}<span>Light</span></label>
      <label>${radio('mode', 'dark', appearance.mode)}<span>Dark</span></label>
    </fieldset>
    <fieldset class="appearance-spacing">
      <legend>Grid spacing</legend>
      <label>Default<select name="gridSpacing">${spacingChoices(gridSpacing)}</select></label>
      ${
        portalId
          ? `<label>This page<select name="pageGridSpacing">
        <option value="">Use default</option>${spacingChoices(selectedOverride)}
      </select></label>`
          : ''
      }
    </fieldset>`;
  const draft = () => ({
    palette: form.elements.palette.value,
    mode: form.elements.mode.value,
  });
  function spacingDraft() {
    return appearanceSpacingDraft(
      portalId,
      form.elements.gridSpacing.value,
      form.elements.pageGridSpacing?.value,
    );
  }
  form.onchange = () => {
    applyAppearance(draft());
    previewGridSpacing(spacingDraft());
  };
  form.onsubmit = (event) => {
    if (event.submitter?.value !== 'apply') return;
    const spacing = spacingDraft();
    Object.assign(state.preferences, spacing);
    saveAppearance(draft());
    previewGridSpacing(state.preferences);
  };
  dialog.onclose = () => {
    applyAppearance(appearance);
    previewGridSpacing(state.preferences);
    opener?.focus({
      preventScroll: true,
    });
  };
  dialog.showModal();
  form.querySelector('[name="palette"]:checked').focus();
}
export function refreshDashboardGreeting(now) {
  const heading = document.querySelector('[data-dashboard-greeting]');
  if (!heading) return;
  const greeting = dashboardGreeting(now, state.preferences.displayName);
  if (heading.textContent === greeting) return;
  if (!window.hqBridge?.updateDashboardGreeting(heading, greeting)) heading.textContent = greeting;
}
export function refreshDashboardClock(now) {
  const clock = document.querySelector('[data-dashboard-clock]');
  if (!clock) return;
  if (
    window.hqBridge?.updateDashboardHeader(clock, {
      clock: dashboardClockLabel(now),
      clockTime: now.toTimeString().slice(0, 5),
    })
  )
    return;
  clock.dateTime = now.toTimeString().slice(0, 5);
  clock.textContent = dashboardClockLabel(now);
}
export function dashboardClockLabel(now) {
  return now.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}
export function renderDashboardHeaderDetails(now, date) {
  const city = esc(currentWeatherLocation()?.name);
  const { weekday, monthDay } = dashboardDateParts(now);
  return `<div class="app-day-meta">
    <div class="app-date-time">
      <span class="app-date-weekday" aria-hidden="true">${weekday}</span>
      <div class="app-date-line">
        <time datetime="${day(now)}" title="${esc(date)}" aria-label="${esc(date)}">${monthDay}</time>
        <time data-dashboard-clock datetime="${now.toTimeString().slice(0, 5)}">${dashboardClockLabel(now)}</time>
      </div>
    </div>
    <div class="dashboard-weather" data-dashboard-weather>
      <button type="button" class="dashboard-weather-forecast" data-open-weather-forecast aria-haspopup="dialog"
        aria-label="Open forecast for ${city}" aria-describedby="dashboard-weather-reading"${city ? '' : ' hidden'}>
        <span class="dashboard-weather-reading" id="dashboard-weather-reading">
          <span class="dashboard-weather-details">
            <span class="dashboard-weather-current" data-weather-current hidden>
              <span class="dashboard-weather-icon" data-weather-icon aria-hidden="true"></span>
              <strong data-weather-temperature></strong>
            </span>
            <span class="visually-hidden" data-weather-summary></span>
          </span>
          <span class="dashboard-weather-forecast-label" aria-hidden="true">Forecast</span>
        </span>
      </button>
      <button type="button" class="weather-city" data-open-weather-location aria-haspopup="dialog"
        aria-label="${city ? `Change weather location, ${city}` : 'Set weather location'}"${city ? ` title="${city}"` : ''}><span>${city || 'Weather'}</span><span class="weather-chevron" aria-hidden="true"></span></button>
    </div>
  </div>`;
}
export function dashboardDateParts(now) {
  return {
    weekday: now.toLocaleDateString('en-US', { weekday: 'long' }),
    monthDay: now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
  };
}
export function dashboardDateLabel(now) {
  return now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}
export function accountMenuName() {
  return normalizeDisplayName(state.preferences.displayName) || 'Personal HQ';
}
export function renderTopBar({
  dashboard = false,
  areaPage = false,
  title = '',
  beforeTitle = '',
  pageActions = '',
  personId = '',
} = {}) {
  const now = new Date();
  const date = dashboardDateLabel(now);
  const avatar = profileAvatarMarkup(profileAvatarPhoto(state.profile), state.profile.avatar);
  return `<header class="app-top-bar${dashboard ? '' : ' app-top-bar--compact'}${areaPage ? ' app-top-bar--area' : ''}" data-top-bar-title="${esc(title)}" data-top-bar-date="${esc(date)}" data-dashboard="${dashboard}" data-area-page="${areaPage}" data-person-id="${esc(personId)}">
    <div class="app-top-content">
      ${
        dashboard
          ? renderDashboardHeaderDetails(now, date)
          : title
            ? `<div class="app-page-title">
        ${beforeTitle}<h1>${esc(title)}</h1>${pageActions}
      </div>`
            : ''
      }
      ${storageOK ? '' : '<div class="workspace-save-warning"><small role="status">Your latest changes are only in this tab.</small><button type="button" class="text-button" data-export-unsaved>Export backup</button></div>'}
    </div>
    <div class="app-top-actions">
    <button type="button" class="app-toolbar-button" data-open-daily-history
      aria-haspopup="dialog" aria-label="Open daily history, ${esc(date)}" title="Daily history">
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M3 12a9 9 0 1 1 2.7 6.4M3 12V6m0 6h6m3-5v5l3 2"/>
      </svg><span class="app-toolbar-label">History</span>
    </button>
    <button type="button" class="app-toolbar-button" data-open-hq-search
      aria-label="Search HQ" aria-keyshortcuts="Control+/" aria-haspopup="dialog" title="Search HQ (Ctrl+/)">
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <circle cx="10.5" cy="10.5" r="6.5"/>
        <path d="m15.1 15.1 4.4 4.4"/>
      </svg><span class="app-toolbar-label">Search</span>
    </button>
    <details class="account-menu" id="account-menu">
      <summary class="account-avatar" aria-label="Profile and preferences" title="Profile and preferences">${avatar}</summary>
      <div class="account-menu-panel">
        <div class="account-menu-identity">
          <span class="account-menu-identity-avatar" aria-hidden="true">${avatar}</span>
          <strong>${esc(accountMenuName())}</strong>
        </div>
        <div class="account-menu-section">
          <button type="button" data-account-section="profile" aria-expanded="false" aria-controls="account-profile-actions">Profile</button>
          <div class="account-menu-group" id="account-profile-actions" hidden>
            <button type="button" data-open-display-name aria-haspopup="dialog">Display name</button>
            <button type="button" data-edit="profile-avatar" aria-haspopup="dialog">Profile picture</button>
          </div>
          <button type="button" data-open-appearance aria-haspopup="dialog">Appearance</button>
        </div>
        <div class="account-menu-section">
          <button type="button" data-edit="media-library" aria-haspopup="dialog">Media</button>
          <a href="${routeHref(peopleDirectoryURL)}" data-account-people${currentRoute() === peopleDirectoryURL ? ' aria-current="page"' : ''}>People</a>
        </div>
        <div class="account-menu-section">
          <button type="button" data-account-section="workspace" aria-expanded="false" aria-controls="account-workspace-actions">Workspace</button>
          <div class="account-menu-group" id="account-workspace-actions" hidden>
            ${hqBeta ? '<p class="workspace-local-note">Saved in this browser.</p>' : ''}
            <button type="button" data-account-backup="export">Export backup</button>
            <button type="button" data-account-backup="file">Restore backup</button>
            ${hqBeta ? `<a href="${routeHref(backupsHelpRoute)}" data-account-help>How backups work</a>` : ''}
          </div>
          ${hqBeta ? `<a href="${routeHref(helpLandingRoute)}" data-account-help>Help</a>` : ''}
        </div>
      </div>
    </details>
    </div>
  </header>`;
}
export function setAppearance(next) {
  return (appearance = next);
}
function setAccountSection(menu, selected = null) {
  for (const button of menu.querySelectorAll('[data-account-section]')) {
    const expanded = button === selected && button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(expanded));
    document.getElementById(button.getAttribute('aria-controls')).hidden = !expanded;
  }
}
let initialized = false;
export function initializeAccountModule() {
  if (initialized) return;
  initialized = true;
  appearance = {
    palette: 'forest',
    mode: 'light',
  };
  try {
    appearance = readAppearance(localStorage.getItem(THEME_KEY));
  } catch {}
  applyAppearance(appearance);
  document.addEventListener('DOMContentLoaded', () => applyAppearance(appearance), {
    once: true,
  });
  document.addEventListener('click', (event) => {
    if (event.target.closest?.('[data-export-unsaved]')) {
      document.getElementById('export')?.click();
      return;
    }
    const menu = document.querySelector('#account-menu');
    if (!menu || menu.closest('[data-react-top-bar]')) return;
    const opener = menu.querySelector('summary');
    if (opener.contains(event.target)) {
      setAccountSection(menu);
      menu.querySelector('.account-menu-identity strong').textContent = accountMenuName();
    }
    if (!menu.open) return;
    const action = event.target.closest(
      '.account-menu-panel button, [data-account-help], [data-account-people]',
    );
    if (action?.matches('[data-account-help], [data-account-people]')) {
      menu.open = false;
      opener.focus({ preventScroll: true });
    } else if (action?.matches('[data-account-section]')) {
      setAccountSection(menu, action);
    } else if (action?.matches('[data-account-backup]')) {
      menu.open = false;
      opener.focus({ preventScroll: true });
      document.getElementById(action.dataset.accountBackup)?.click();
    } else if (action?.matches('[data-open-display-name], [data-open-appearance], [data-edit]')) {
      menu.open = false;
      opener.focus({ preventScroll: true });
      if (action.matches('[data-open-display-name]')) openDisplayName(opener);
      if (action.matches('[data-open-appearance]')) openAppearance(opener);
    } else if (!menu.contains(event.target)) {
      menu.open = false;
    }
  });
  document.addEventListener(
    'toggle',
    (event) => {
      const menu = event.target;
      if (menu.id === 'account-menu' && !menu.open && !menu.closest('[data-react-top-bar]'))
        setAccountSection(menu);
    },
    true,
  );
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    const menu = document.querySelector('#account-menu[open]');
    if (menu && !menu.closest('[data-react-top-bar]')) {
      menu.open = false;
      menu.querySelector('summary')?.focus();
    }
  });
}
