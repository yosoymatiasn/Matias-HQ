import { currentRoute } from '../app/navigation';
import { readSiteIconChoice, safeURL } from '../domain/links';
import { readEventSchedules } from '../components/schedule/read-event-schedules';
import { comparisonRenderers } from '../compat/rendering-mode';
import { dialog, linkKey, removeListItem, save, state, storageOK } from './app.js';
import { esc } from './html.js';
import { render } from './page-render.js';
import { toast } from './browser-feedback.js';
import {
  cardGridAttributes,
  cardGridGripMarkup,
  cardGridItemAttributes,
  refreshPortalLayout,
} from './card-layout.js';
import {
  linkLayoutField,
  linkVisualFields,
  linkVisualMarkup,
  readLinkVisual,
  validLinkLayout,
  validLinkVisual,
} from './link-visuals.js';
import { commitNycCategory, removeNycCategory } from './nyc-category.js';
import { archiveNycFromEditor, commitNycLink } from './nyc-editor.js';
import {
  nycScheduleFields,
  renderNycUpcoming,
  validNycSchedule,
  wireNycScheduleEditor,
} from './nyc-schedules.js';
import {
  editorDisclosure,
  liveCardEditor,
  portalCardAddButton,
  portalEditor,
  renderAddCardTile,
} from './portal-cards.js';
import { reorderEntries } from './reorder.js';
import { sandboxPreview } from './sandbox.js';
export const NYC_ROUTE = '#around-nyc';
export const nycLegacySections = ['go', 'try', 'sources'];
export const nycUnsorted = {
  id: 'unsorted',
  name: 'Unsorted',
};
export const nycFlagLabels = {
  nearby: 'Nearby',
  free: 'Free',
  dropIn: 'Drop-in',
};
export let nycFilterLabels;
export let nycFilters;
export let nycEventRange;
export const nycCategoryPicks = [
  {
    id: 'live',
    name: 'Live performances',
    order: ['barge', 'the-tank', 'segal', 'atrium', 'rockness', 'bric', 'summerstage'],
  },
  {
    id: 'film-art',
    name: 'Film & art',
    order: ['balkon', 'nitehawk', 'bam-film', 'film', 'village-east', 'whitney', 'culture-pass'],
  },
  {
    id: 'volunteer',
    name: 'Volunteering',
    order: ['prospect-volunteer', 'chips', 'new-york-cares', 'bbg-volunteer'],
  },
  {
    id: 'nightlife',
    name: 'Nightlife & games',
    order: ['trivia-league', 'bell-house', 'sudoku'],
  },
  {
    id: 'learn',
    name: 'Classes, talks & language',
    order: [
      'spanish',
      'bpl-events',
      'lectures-on-tap',
      'brainery',
      'books',
      'ohny',
      'performing-arts-library',
    ],
  },
  {
    id: 'outdoors',
    name: 'Outdoors & sports',
    order: ['prospect', 'movement', 'volo', 'parks-events'],
  },
  {
    id: 'discover',
    name: 'City calendars & perks',
    order: ['skint', 'social-fabric', 'happenings', 'idnyc-benefits'],
  },
];
export const nycNewLinks = [
  {
    id: 'nyc-segal',
    name: 'Segal Theatre Center',
    url: 'https://www.thesegalcenter.org/events',
    note: 'Look for staged readings, screenings, and conversations with theater makers.',
    neighborhood: 'Midtown',
    tags: 'Theater, Talks',
    flags: [],
  },
  {
    id: 'nyc-balkon',
    name: 'Balkon',
    url: 'https://balkon.film/',
    note: 'Compare repertory and independent film showtimes across NYC on one calendar.',
    neighborhood: '',
    tags: 'Film, Calendar',
    flags: [],
  },
  {
    id: 'nyc-nitehawk',
    name: 'Nitehawk Prospect Park',
    url: 'https://nitehawkcinema.com/prospectpark/',
    note: 'Check the local showtimes and special screenings.',
    neighborhood: 'Windsor Terrace',
    tags: 'Film',
    flags: ['nearby'],
  },
  {
    id: 'nyc-bam-film',
    name: 'BAM Film',
    url: 'https://www.bam.org/film',
    note: 'Browse curated film series, retrospectives, and screenings with guests.',
    neighborhood: 'Fort Greene',
    tags: 'Film',
    flags: [],
  },
  {
    id: 'nyc-chips',
    name: 'Volunteer with CHiPS',
    url: 'https://www.chipsonline.org/volunteer',
    note: 'Look for a meal-service or pantry shift in Brooklyn.',
    neighborhood: 'Park Slope',
    tags: 'Volunteering, Food',
    flags: ['nearby'],
  },
  {
    id: 'nyc-bbg-volunteer',
    name: 'Brooklyn Botanic Garden volunteering',
    url: 'https://www.bbg.org/support/volunteer',
    note: 'Check for openings in the garden or visitor programs as positions become available.',
    neighborhood: 'Brooklyn Botanic Garden',
    tags: 'Volunteering, Gardening',
    flags: ['nearby'],
  },
  {
    id: 'nyc-bell-house',
    name: 'The Bell House',
    url: 'https://www.livenation.com/venue/KovZ917ARvk/the-bell-house-events',
    note: 'Browse the venue calendar for comedy, music, and other live shows.',
    neighborhood: 'Gowanus',
    tags: 'Comedy, Nightlife',
    flags: ['nearby'],
  },
  {
    id: 'nyc-bpl-events',
    name: 'Brooklyn Public Library events',
    url: 'https://www.bklynlibrary.org/calendar',
    note: 'Filter by Central Library for talks and workshops near Grand Army Plaza.',
    neighborhood: 'Brooklyn',
    tags: 'Library, Talks',
    flags: ['free'],
  },
  {
    id: 'nyc-ohny',
    name: 'Open House New York',
    url: 'https://ohny.org/calendar/',
    note: 'Check for architecture tours and behind-the-scenes visits to city infrastructure.',
    neighborhood: '',
    tags: 'Architecture, History',
    flags: [],
  },
  {
    id: 'nyc-parks-events',
    name: 'NYC Parks events',
    url: 'https://nycgovparks.org/events',
    note: 'Find free and low-cost park programs, walks, and outdoor activities by borough.',
    neighborhood: '',
    tags: 'Outdoors, Calendar',
    flags: [],
  },
];
export const nycStarters = [
  {
    id: 'nyc-movement',
    section: 'go',
    name: 'Movement Gowanus',
    url: 'https://movementgyms.com/gowanus/',
    note: 'Climb after work or text a friend to join.',
    neighborhood: 'Gowanus',
    tags: 'Climbing',
    flags: ['nearby', 'dropIn'],
  },
  {
    id: 'nyc-prospect',
    section: 'go',
    name: 'Prospect Park',
    url: 'https://www.prospectpark.org/visit-the-park/',
    note: 'A loop from Grand Army Plaza when I want to get outside.',
    neighborhood: 'Prospect Park',
    tags: 'Outdoors',
    flags: ['nearby', 'free', 'dropIn'],
  },
  {
    id: 'nyc-barge',
    section: 'go',
    name: 'Bargemusic',
    url: 'https://brooklynbridgepark.org/event-series/bargemusic-concerts/',
    note: 'Check what’s playing at the boathouse when I’m up for chamber music.',
    neighborhood: 'Brooklyn Bridge Park',
    tags: 'Music',
    flags: ['free'],
  },
  {
    id: 'nyc-film',
    section: 'go',
    name: 'Metrograph',
    url: 'https://metrograph.com/film/',
    note: 'Look for a screening with a director or actor Q&A.',
    neighborhood: 'Lower East Side',
    tags: 'Film',
    flags: [],
  },
  {
    id: 'nyc-sudoku',
    section: 'try',
    name: 'sudocute',
    url: 'https://www.instagram.com/sudocute/',
    note: 'Try a live puzzle night. The puzzle gives me something to do if I go solo.',
    neighborhood: '',
    tags: 'Games',
    flags: ['free'],
  },
  {
    id: 'nyc-spanish',
    section: 'try',
    name: 'Brooklyn Spanish Club',
    url: 'https://www.meetup.com/brooklyn-spanish-language-exchange/',
    note: 'A chance to get some Spanish out of my head and into conversation.',
    neighborhood: 'Downtown Brooklyn',
    tags: 'Spanish',
    flags: [],
  },
  {
    id: 'nyc-atrium',
    section: 'try',
    name: 'David Rubenstein Atrium',
    url: 'https://lincolncenter.org/venue/atrium/v/calendar',
    note: 'Look for a free set, especially if there’s Latin American music on the bill.',
    neighborhood: 'Lincoln Center',
    tags: 'Music',
    flags: ['free', 'dropIn'],
  },
  {
    id: 'nyc-social-fabric',
    section: 'sources',
    name: 'Social Fabric NYC',
    url: 'https://www.socialfabric.nyc/',
    note: 'Find recurring groups and see what it’s like to show up.',
    neighborhood: '',
    tags: '',
    flags: [],
  },
  {
    id: 'nyc-skint',
    section: 'sources',
    name: 'The Skint',
    url: 'https://theskint.com/',
    note: 'Free and inexpensive plans for an open evening.',
    neighborhood: '',
    tags: '',
    flags: [],
  },
  {
    id: 'nyc-books',
    section: 'sources',
    name: 'Book Events NYC',
    url: 'https://bookevents.nyc/',
    note: 'Bookstore talks, readings, and literary events.',
    neighborhood: '',
    tags: 'Books',
    flags: [],
  },
  {
    id: 'nyc-happenings',
    section: 'sources',
    name: 'NYC Happenings',
    url: 'https://nyc-happenings.com/',
    note: 'Check several calendars together when I know my date and neighborhood.',
    neighborhood: '',
    tags: '',
    flags: [],
  },
];
export const nycBookmarkPicks = [
  {
    id: 'nyc-village-east',
    section: 'go',
    name: 'Village East by Angelika',
    url: 'https://angelikafilmcenter.com/villageeast',
    note: 'Check showtimes for an indie or repertory film.',
    neighborhood: 'East Village',
    tags: 'Film',
    flags: [],
  },
  {
    id: 'nyc-whitney',
    section: 'go',
    name: 'Whitney · Free Days and Nights',
    url: 'https://whitney.org/visit/free-admission',
    note: 'Look for a free Friday night or second Sunday. Reserve a ticket in advance.',
    neighborhood: 'Meatpacking District',
    tags: 'Art',
    flags: ['free'],
  },
  {
    id: 'nyc-brainery',
    section: 'try',
    name: 'Brooklyn Brainery',
    url: 'https://brooklynbrainery.com/courses',
    note: 'Pick a class that’s worth an evening on its own. Start with the history and hands-on ones.',
    neighborhood: 'Brooklyn',
    tags: 'Classes, History',
    flags: [],
  },
  {
    id: 'nyc-lectures-on-tap',
    section: 'try',
    name: 'Lectures on Tap',
    url: 'https://lecturesontap.com/nyc',
    note: 'An evening at a bar built around a subject I’d actually want to talk about.',
    neighborhood: '',
    tags: 'Learning',
    flags: [],
  },
  {
    id: 'nyc-trivia-league',
    section: 'try',
    name: 'NYC Trivia League',
    url: 'https://nyctrivialeague.com/',
    note: 'Find a Brooklyn night and ask a couple of people to make a team.',
    neighborhood: '',
    tags: 'Games',
    flags: [],
  },
  {
    id: 'nyc-the-tank',
    section: 'try',
    name: 'The Tank',
    url: 'https://thetanknyc.org/tankcalendar',
    note: 'Look for a new play or a small performance I wouldn’t see on Broadway.',
    neighborhood: 'Midtown',
    tags: 'Theater',
    flags: [],
  },
  {
    id: 'nyc-prospect-volunteer',
    section: 'try',
    name: 'Volunteer in Prospect Park',
    url: 'https://www.prospectpark.org/get-involved/volunteer/',
    note: 'Try a neighborhood cleanup or a park care shift. Check the calendar and sign up.',
    neighborhood: 'Prospect Park',
    tags: 'Volunteering, Outdoors',
    flags: ['nearby', 'free'],
  },
  {
    id: 'nyc-idnyc-benefits',
    section: 'sources',
    name: 'IDNYC Benefits',
    url: 'https://www.nyc.gov/site/idnyc/benefits/benefits.page',
    note: 'Check the current museum memberships and other cardholder perks.',
    neighborhood: '',
    tags: 'Discounts',
    flags: [],
  },
  {
    id: 'nyc-culture-pass',
    section: 'sources',
    name: 'Culture Pass',
    url: 'https://www.culturepass.nyc/',
    note: 'Use a participating library card to reserve free admission at cultural institutions.',
    neighborhood: '',
    tags: 'Museums, Library',
    flags: ['free'],
  },
  {
    id: 'nyc-rockness',
    section: 'sources',
    name: 'Oh My Rockness',
    url: 'https://www.ohmyrockness.com/',
    note: 'The calendar to check for an indie show.',
    neighborhood: '',
    tags: 'Music',
    flags: [],
  },
  {
    id: 'nyc-summerstage',
    section: 'sources',
    name: 'SummerStage',
    url: 'https://cityparksfoundation.org/summerstage/',
    note: 'Check the summer lineup for outdoor concerts, including free shows.',
    neighborhood: '',
    tags: 'Music, Seasonal',
    flags: [],
  },
  {
    id: 'nyc-bric',
    section: 'sources',
    name: 'BRIC Celebrate Brooklyn!',
    url: 'https://bricartsmedia.org/celebrate-brooklyn/',
    note: 'Watch for the Bandshell lineup when summer rolls around.',
    neighborhood: 'Prospect Park',
    tags: 'Music, Seasonal',
    flags: ['nearby'],
  },
  {
    id: 'nyc-performing-arts-library',
    section: 'sources',
    name: 'NYPL Library for the Performing Arts',
    url: 'https://www.nypl.org/locations/lpa',
    note: 'Look up scripts, performance archives, and programs for a theater research day.',
    neighborhood: 'Lincoln Center',
    tags: 'Theater, Library',
    flags: [],
  },
  {
    id: 'nyc-new-york-cares',
    section: 'sources',
    name: 'New York Cares',
    url: 'https://www.newyorkcares.org/volunteers',
    note: 'Look for a park or community project that fits an open day.',
    neighborhood: '',
    tags: 'Volunteering',
    flags: [],
  },
  {
    id: 'nyc-volo',
    section: 'sources',
    name: 'Volo NYC',
    url: 'https://www.volosports.com/new-york-metro-area',
    note: 'Check pickup soccer or basketball before committing to a whole league.',
    neighborhood: '',
    tags: 'Sports',
    flags: [],
  },
];
export function addNycBookmarks(data) {
  if (data.nycBookmarksAdded === true) return data;
  const entries = data.nyc ?? nycStarters;
  const nameKey = (name) =>
    name
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]/gu, '');
  const additions = nycBookmarkPicks.filter(
    (pick) =>
      !entries.some(
        (entry) =>
          entry.id === pick.id ||
          nameKey(entry.name) === nameKey(pick.name) ||
          linkKey(entry.url) === linkKey(pick.url),
      ),
  );
  data.nyc = [...entries, ...additions];
  data.nycBookmarksAdded = true;
  return data;
}
export function addNycCategories(data) {
  if (data.nycCategories !== undefined) return data;
  const original = data.nyc ?? nycStarters;
  const nameKey = (name) =>
    name
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]/gu, '');
  const matchingPick = (entry) =>
    nycNewLinks.find(
      (pick) =>
        pick.id === entry.id ||
        nameKey(pick.name) === nameKey(entry.name) ||
        linkKey(pick.url) === linkKey(entry.url),
    );
  const additions = nycNewLinks.filter(
    (pick) => !original.some((entry) => matchingPick(entry) === pick),
  );
  const order = new Map(
    nycCategoryPicks.flatMap(({ id, order: links }) =>
      links.map((link, index) => [
        `nyc-${link}`,
        {
          category: id,
          index,
        },
      ]),
    ),
  );
  const themes = [
    ['volunteer', /volunteer|mutual aid|stewardship/],
    ['film-art', /film|cinema|museum|gallery|exhibit/],
    ['nightlife', /nightlife|trivia|comedy|games|puzzle|jazz club/],
    ['live', /theat(?:er|re)|music|concert|performance/],
    ['learn', /learn|class|history|books?|library|talks?|language|spanish/],
    ['outdoors', /outdoors|park|sport|climb|hiking|pickup/],
    ['discover', /calendar|discount|perks/],
  ];
  const entries = [...original, ...additions].map((entry) => {
    const pick = order.get(entry.id) ?? order.get(matchingPick(entry)?.id);
    const text = `${entry.name} ${entry.tags}`.toLowerCase();
    const section =
      pick?.category ?? themes.find(([, pattern]) => pattern.test(text))?.[0] ?? nycUnsorted.id;
    return {
      entry: {
        ...entry,
        section,
        starred: entry.starred ?? entry.section === 'go',
      },
      rank: pick?.index ?? Infinity,
    };
  });
  data.nyc = entries.sort((a, b) => a.rank - b.rank).map(({ entry }) => entry);
  data.nycCategories = nycCategoryPicks.map(({ id, name }) => ({
    id,
    name,
  }));
  return data;
}
export function validNyc(entries, categories) {
  if (
    categories !== undefined &&
    (!Array.isArray(categories) ||
      !categories.every(
        (category) =>
          category &&
          typeof category.id === 'string' &&
          category.id.trim() &&
          category.id !== nycUnsorted.id &&
          typeof category.name === 'string' &&
          category.name.trim() &&
          validLinkVisual(category.visual) &&
          validLinkLayout(category.linkLayout) &&
          (category.collapsed === undefined || typeof category.collapsed === 'boolean'),
      ) ||
      new Set(categories.map((category) => category.id)).size !== categories.length)
  )
    return false;
  const sections =
    categories === undefined
      ? nycLegacySections
      : [...categories.map((category) => category.id), nycUnsorted.id];
  if (entries === undefined) return true;
  if (!Array.isArray(entries)) return false;
  const ids = new Set();
  for (const entry of entries) {
    if (
      !entry ||
      !['id', 'name', 'url', 'note', 'neighborhood', 'tags'].every(
        (key) => typeof entry[key] === 'string',
      ) ||
      ids.has(entry.id) ||
      !sections.includes(entry.section) ||
      !safeURL(entry.url) ||
      !validLinkVisual(entry.visual) ||
      (entry.starred !== undefined && typeof entry.starred !== 'boolean') ||
      !Array.isArray(entry.flags) ||
      !entry.flags.every((flag) => Object.hasOwn(nycFlagLabels, flag)) ||
      (entry.schedules !== undefined &&
        (!Array.isArray(entry.schedules) || !entry.schedules.every(validNycSchedule)))
    )
      return false;
    ids.add(entry.id);
  }
  return true;
}
export function nycEntries() {
  return state.nyc ?? [];
}
export function archiveNycLink(id) {
  return removeListItem(nycEntries, id, 'Link', {
    removed: 'Moved to Archive.',
    restored: 'Link restored.',
    onRemove(entry) {
      (state.nycArchive ??= []).push(entry);
    },
    onRestore(entry) {
      const archived = state.nycArchive?.find((item) => item.id === id);
      if (archived) entry.section = archived.section;
      state.nycArchive = (state.nycArchive ?? []).filter((item) => item.id !== id);
    },
  });
}
export function restoreNycLink(id) {
  const index = state.nycArchive?.findIndex((entry) => entry.id === id) ?? -1;
  if (index < 0) return;
  const [entry] = state.nycArchive.splice(index, 1);
  (state.nyc ??= []).push(entry);
  save();
  render();
  document.querySelector('[data-nyc-archive] summary')?.focus({
    preventScroll: true,
  });
  if (storageOK) toast('Link restored.');
}
export function nycArchiveContents(entries = state.nycArchive ?? []) {
  return `<summary>Archive <small>${entries.length}</small></summary>
    ${
      entries.length
        ? `<ul>${entries
            .map(
              (entry) => `<li>
      <a class="nyc-entry-link" href="${esc(entry.url)}" target="_blank" rel="noopener noreferrer">
        ${linkVisualMarkup(entry.visual, entry.url, entry.name)}<span class="link-visual-text">${esc(entry.name)}</span>
      </a>
      <button type="button" class="text-button" data-restore-nyc="${esc(entry.id)}" aria-label="Restore ${esc(entry.name)}">Restore</button>
    </li>`,
            )
            .join('')}</ul>`
        : '<p class="empty">No archived links.</p>'
    }`;
}
export function renderNycArchive() {
  const open = document.querySelector('[data-nyc-archive]')?.open;
  return `<details class="nyc-archive" data-nyc-archive data-nyc-view="archive"${open ? ' open' : ''}>${nycArchiveContents()}</details>`;
}
export function nycMatches(entry) {
  return [...nycFilters].every((filter) =>
    filter === 'starred' ? entry.starred : entry.flags.includes(filter),
  );
}
export function nycEntryDetail(entry) {
  return [
    entry.neighborhood,
    entry.tags,
    ...entry.flags.filter((flag) => flag !== 'nearby').map((flag) => nycFlagLabels[flag]),
  ]
    .filter(Boolean)
    .join(' · ');
}
export function nycEntryRow(entry) {
  const detail = nycEntryDetail(entry);
  return `<li class="nyc-entry link-row" data-reorder-item="${esc(entry.id)}">
    <div class="nyc-entry-copy">
      <div class="nyc-entry-heading">
        <a class="nyc-entry-link link-row-target" draggable="false" href="${esc(entry.url)}" target="_blank" rel="noopener noreferrer">
          ${linkVisualMarkup(entry.visual, entry.url, entry.name)}<span class="link-visual-text">${esc(entry.name)}</span>
        </a>
        <div class="nyc-entry-actions">
          <button type="button" class="nyc-edit item-edit-button" data-edit="nyc" data-id="${esc(entry.id)}"
            aria-label="Edit ${esc(entry.name)}" title="Edit link" aria-haspopup="dialog"><span aria-hidden="true">✎</span></button>
          <button type="button" class="nyc-edit nyc-star" data-nyc-star="${esc(entry.id)}" aria-pressed="${Boolean(entry.starred)}"
            aria-label="Star ${esc(entry.name)}" title="Toggle favorite"><span aria-hidden="true">${entry.starred ? '★' : '☆'}</span></button>
        </div>
      </div>
      ${entry.note ? `<p class="nyc-note">${esc(entry.note)}</p>` : ''}
      ${detail.length ? `<p class="nyc-meta">${esc(detail)}</p>` : ''}
    </div>
  </li>`;
}
export function nycSectionContents(category, entries, filtered) {
  const id = esc(category.id);
  const editable = category.id !== nycUnsorted.id;
  const collapsed = category.collapsed && !filtered;
  return `${cardGridGripMarkup()}
    <div class="panel-head portal-card-head">
      <h2>${linkVisualMarkup(category.visual)}${esc(category.name)}</h2>
      <div class="portal-card-actions">
        ${
          editable
            ? `<button type="button" class="portal-icon-button" data-nyc-collapse="${id}" aria-expanded="${!collapsed}"
          aria-label="Toggle ${esc(category.name)}" aria-controls="nyc-card-${id}"${filtered ? ' hidden' : ''}><span class="disclosure-chevron" aria-hidden="true"></span></button>
          <button type="button" class="portal-icon-button card-options" data-edit="nyc-category" data-id="${id}" aria-label="Options for ${esc(category.name)}">⋯</button>`
            : ''
        }
      </div>
    </div>
    <div id="nyc-card-${id}"${collapsed ? ' hidden' : ''}>
      ${entries.length ? `<ul class="nyc-list link-visual-list${category.linkLayout === 'grid' ? ' link-visual-grid' : ''}" data-reorder-group${category.linkLayout === 'grid' ? ' data-reorder-layout="grid"' : ''}>${entries.map(nycEntryRow).join('')}</ul>` : ''}
      ${portalCardAddButton(
        {
          id: category.id,
          title: category.name,
        },
        'nyc',
        'link',
      )}
    </div>`;
}
export function nycSection(category, entries, filtered) {
  return `<section class="panel nyc-section" data-nyc-category="${esc(category.id)}" ${cardGridItemAttributes(category.id)} data-nyc-view="category" data-nyc-filtered="${Boolean(filtered)}">${nycSectionContents(category, entries, filtered)}</section>`;
}
export function renderNycResults() {
  const entries = nycEntries().filter(nycMatches);
  const filtered = Boolean(nycFilters.size);
  const cards = state.nycCategories
    .map((category) => ({
      category,
      items: entries.filter((entry) => entry.section === category.id),
    }))
    .filter(({ items }) => items.length || !filtered);
  const unsorted = entries.filter((entry) => entry.section === nycUnsorted.id);
  return `${renderNycUpcoming(entries)}
  <section aria-labelledby="nyc-saved-title">
    <div class="section-head nyc-saved-heading">
      <h2 id="nyc-saved-title">Saved links</h2>
      <button type="button" class="text-button" id="nyc-save-link" data-edit="nyc" aria-haspopup="dialog">
        <span aria-hidden="true">+</span> Add link
      </button>
    </div>
    <div class="portal-grid" ${cardGridAttributes(NYC_ROUTE)}>
      ${cards.map(({ category, items }) => nycSection(category, items, filtered)).join('')}
      ${unsorted.length ? nycSection(nycUnsorted, unsorted, filtered) : ''}
    </div>
    ${filtered && !entries.length ? '<div class="nyc-empty-results"><p class="empty">No saved links match.</p><button type="button" class="text-button" data-nyc-clear-filters>Clear filters</button></div>' : ''}
    ${renderAddCardTile('new-nyc-category', 'Add category')}
  </section>
  ${renderNycArchive()}`;
}
export function refreshNycResults() {
  if (sandboxPreview?.group === 'Modules') return render();
  if (window.hqBridge?.refreshNycPage()) {
    refreshPortalLayout();
    return;
  }
  window.hqBridge?.beforeNycRender();
  document.querySelector('#nyc-results').innerHTML = renderNycResults();
  window.hqBridge?.afterNycRender();
  const status = document.querySelector('#nyc-list-status');
  if (!status.closest('[data-react-nyc-view]'))
    status.textContent = `${nycEntries().filter(nycMatches).length} links shown`;
  refreshPortalLayout();
}
export function nycToolbarContents() {
  return `
    <div class="nyc-filter-group" role="group" aria-label="Filter saved links">
      ${Object.entries(nycFilterLabels)
        .map(
          ([flag, label]) =>
            `<button type="button" class="nyc-filter" data-nyc-filter="${flag}" aria-pressed="${nycFilters.has(flag)}">${label}</button>`,
        )
        .join('')}
    </div>
    <span class="visually-hidden" id="nyc-list-status" role="status">${nycEntries().filter(nycMatches).length} links shown</span>
  `;
}
export function renderNyc() {
  return `<div class="nyc-toolbar" data-nyc-view="filters">${nycToolbarContents()}</div><div id="nyc-results">${renderNycResults()}</div>`;
}
export function editNycCategory(id, opener) {
  if (window.hqBridge?.tryNycCategory(id, opener)) return;
  if (!comparisonRenderers) return;
  const currentCategory = () => state.nycCategories.find((item) => item.id === id);
  const category = currentCategory();
  if (id && !category) return;
  const markup = `
    <label>Name<input name="name" maxlength="80" required value="${esc(category?.name)}"></label>
    ${linkLayoutField(category?.linkLayout)}${linkVisualFields(category?.visual)}
  `;
  if (!category)
    return portalEditor(
      'Add category',
      markup,
      (fields) => {
        return commitNycCategory({
          name: fields.name.value,
          layout: fields.linkLayout?.value,
          icon: fields.linkIcon?.value,
          mediaId: fields.linkMedia?.value,
        });
      },
      'Add category',
    );
  const { editor, apply } = liveCardEditor('Category settings', markup, currentCategory, {
    opener,
    secondaryAction:
      '<button type="button" class="card-settings-remove" data-delete-nyc-category>Remove category</button>',
  });
  const name = editor.querySelector('[name="name"]');
  const categoryName = () => {
    const current = currentCategory();
    if (current && !name.value.trim()) name.value = current.name;
  };
  name.addEventListener('input', (event) => {
    const next = name.value.trim();
    if (next && !event.isComposing)
      apply({
        name: next,
      });
  });
  name.addEventListener('change', categoryName);
  editor.querySelector('[name="linkLayout"]').addEventListener('change', (event) => {
    if (validLinkLayout(event.target.value))
      apply({
        linkLayout: event.target.value,
      });
  });
  const updateVisual = (event) => {
    if (!event.isComposing)
      apply({
        visual: readLinkVisual(editor.closest('form').elements, currentCategory()?.visual),
      });
  };
  editor.querySelector('[name="linkIcon"]').addEventListener('input', updateVisual);
  editor.querySelector('[name="linkMedia"]')?.addEventListener('change', updateVisual);
  dialog
    .querySelector('[data-delete-nyc-category]')
    ?.addEventListener('click', () => removeNycCategory(id));
}
export function moveNycLink(sourceId, targetId) {
  if (currentRoute() !== NYC_ROUTE) return;
  const entries = nycEntries();
  const source = entries.find((entry) => entry.id === sourceId);
  if (!source) return;
  const inGroup = (entry) => entry.section === source.section && nycMatches(entry);
  const ordered = reorderEntries(entries, sourceId, targetId, inGroup);
  if (ordered === entries) return;
  state.nyc = ordered;
  save();
  render();
  const visible = ordered.filter(inGroup);
  const position = visible.findIndex((entry) => entry.id === sourceId) + 1;
  document.querySelector('#nyc-list-status').textContent =
    `${source.name} moved to position ${position} of ${visible.length}`;
}
export function nycURL(value) {
  const text = value.trim();
  if (!text) return null;
  const withScheme = /^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`;
  return safeURL(withScheme) ? new URL(withScheme) : null;
}
export function nycCategoryOptions(section) {
  return [nycUnsorted, ...state.nycCategories]
    .map(
      ({ id, name }) =>
        `<option value="${esc(id)}"${id === section ? ' selected' : ''}>${esc(name)}</option>`,
    )
    .join('');
}
export function storeNycLink(next) {
  const items = nycEntries();
  const current = items.find((item) => item.id === next.id);
  state.nyc =
    current?.section === next.section
      ? items.map((item) => (item.id === next.id ? next : item))
      : [...items.filter((item) => item.id !== next.id), next];
  if (!nycMatches(next)) nycFilters.clear();
  const category = state.nycCategories.find((item) => item.id === next.section);
  if (category) category.collapsed = false;
}
export function editNyc(id, categoryId) {
  if (window.hqBridge?.tryNycEditor(id, categoryId)) return;
  if (!comparisonRenderers) return;
  const entry = nycEntries().find((item) => item.id === id);
  if (id && !entry) return;
  const section = entry?.section ?? categoryId ?? nycUnsorted.id;
  const details = `
    <label class="nyc-link-note">Note<textarea name="note" maxlength="500" rows="2">${esc(entry?.note)}</textarea></label>
      <label>Neighborhood<input name="neighborhood" maxlength="100" value="${esc(entry?.neighborhood)}"></label>
      <label>Tags<input name="tags" maxlength="120" placeholder="Film, Spanish, climbing…" value="${esc(entry?.tags)}"></label>
      <fieldset class="nyc-checkboxes"><legend class="visually-hidden">Filters</legend>
        ${Object.entries(nycFlagLabels)
          .map(
            ([flag, label]) =>
              `<label><input type="checkbox" name="${flag}" ${entry?.flags.includes(flag) ? 'checked' : ''}> ${label}</label>`,
          )
          .join('')}
      </fieldset>
  `;
  const scheduleCount = entry?.schedules?.length ?? 0;
  const schedule = editorDisclosure(
    'Schedule',
    `
      <div data-schedule-rules>${(entry?.schedules ?? []).map(nycScheduleFields).join('')}</div>
      <p class="nyc-schedule-error" data-schedule-error role="alert"></p>
      <button type="button" class="text-button" data-add-schedule>+ Add schedule</button>
  `,
    scheduleCount ? `${scheduleCount} ${scheduleCount === 1 ? 'schedule' : 'schedules'}` : '',
  );
  const editor = portalEditor(
    entry ? 'Edit link' : 'Add link',
    `
    <label>Address<input name="url" inputmode="url" required${entry ? '' : ' autofocus'} maxlength="2048" placeholder="https://…" value="${esc(entry?.url)}"></label>
    <label>Name<input name="title" maxlength="120" placeholder="Uses the website name if blank" value="${esc(entry?.name)}"></label>
    <label>Category<select name="section">${nycCategoryOptions(section)}</select></label>
    ${editorDisclosure('Details', details, entry?.neighborhood ?? '')}
    ${schedule}
    ${linkVisualFields(entry?.visual, true)}
  `,
    (fields) => {
      const result = commitNycLink(id, {
        url: fields.url.value,
        name: fields.title.value,
        section: fields.section.value,
        note: fields.note.value,
        neighborhood: fields.neighborhood.value,
        tags: fields.tags.value,
        flags: Object.keys(nycFlagLabels).filter((flag) => fields[flag].checked),
        schedules: readEventSchedules(editor),
        icon: fields.linkIcon?.value,
        mediaId: fields.linkMedia?.value,
        hideFavicon: readSiteIconChoice(fields.siteIcon?.value),
      });
      if (!result.ok && result.field === 'url') {
        fields.url.setCustomValidity(result.error);
        fields.url.reportValidity();
      }
      if (result.ok || result.field === 'schedule')
        editor.querySelector('[data-schedule-error]').textContent = result.ok ? '' : result.error;
      if (!result.ok && result.field === 'schedule')
        editor.querySelector('details:has([data-schedule-rules])').open = true;
      return result.ok;
    },
    entry ? 'Save changes' : 'Save link',
    {
      secondaryAction: entry
        ? '<button type="button" class="text-button item-remove-action" id="archive-nyc">Move to Archive</button>'
        : '',
    },
  );
  wireNycScheduleEditor(editor);
  const linkInput = editor.querySelector('[name="url"]');
  linkInput.addEventListener('input', () => linkInput.setCustomValidity(''));
  dialog.querySelector('#archive-nyc')?.addEventListener('click', (event) => {
    archiveNycFromEditor(entry.id, event.detail === 0);
  });
}
export function setNycEventRange(next) {
  return (nycEventRange = next);
}
let initialized = false;
export function initializeNycModule() {
  if (initialized) return;
  initialized = true;
  nycFilterLabels = {
    starred: 'Starred',
    ...nycFlagLabels,
  };
  nycFilters = new Set();
  nycEventRange = 'upcoming';
}
