const { openHq } = require('./hq.cjs');

// Synthetic data only: this never opens the user's browser storage.
function migrationFixture(now) {
  const runtime = now
    ? {
        Date: class extends Date {
          constructor(...args) {
            super(...(args.length ? args : [now.getTime()]));
          }
          static now() {
            return now.getTime();
          }
        },
      }
    : undefined;
  const hq = openHq(undefined, undefined, undefined, runtime);
  return JSON.parse(
    hq.run(`
    state = sandboxFixture(state.preferences);
    state.dashboard.cards.push({id: 'note-pin', type: 'pinned', areaId: sandboxAreaId, cardId: 'notes'});
    state.pinboard.cards.push({id: 'independent-note', type: 'notes', title: 'Shopping note', note: 'Remember coffee', items: []});
    initializeHqState(state, state.preferences);
    JSON.stringify(state);
  `),
  );
}

function linksFixture() {
  const fixture = migrationFixture();
  fixture.dashboard.cards.push({
    id: 'link-pin',
    type: 'pinned',
    areaId: 'sandbox-example',
    cardId: 'links',
  });
  fixture.pinboard.cards.push({
    id: 'resources',
    type: 'links',
    title: 'Other resources',
    items: [
      {
        id: 'calendar',
        name: 'Independent calendar',
        url: 'https://example.com/independent',
        visual: { icon: '★' },
      },
      {
        id: 'obsidian',
        name: 'Local <note>',
        url: 'obsidian://open?vault=Example&file=Scene',
        visual: { hideFavicon: true },
      },
    ],
  });
  fixture.pinboard.cards.push({
    id: 'empty-links',
    type: 'links',
    title: 'Empty resources',
    appearance: 'compact',
    items: [],
  });
  fixture.areas
    .find((area) => area.id === 'relationships')
    .people[0].cards.push({
      id: 'person-links',
      type: 'links',
      title: 'Contact links',
      items: [{ id: 'calendar', name: 'Sam website', url: 'https://example.com/sam' }],
    });
  return fixture;
}

function readingFixture() {
  const fixture = migrationFixture();
  fixture.dashboard.cards.push({
    id: 'reading-pin',
    type: 'pinned',
    areaId: 'sandbox-example',
    cardId: 'reading',
  });
  fixture.areas[0].cards.push({
    id: 'empty-reading',
    type: 'reading',
    title: 'Reading shelf',
    items: [],
    readingPickId: '',
    tabId: 'references',
  });
  return fixture;
}
function historyFixture() {
  const fixture = migrationFixture();
  const entry = Object.values(fixture.dayHistory).find((item) => item.plan);
  fixture.dayHistory = { '2026-12-02': structuredClone(entry) };
  const current = fixture.dayHistory['2026-12-02'];
  current.routines = [
    { id: 'a', text: 'First routine', area: 'Practice' },
    { id: 'b', text: 'Second routine', area: 'Practice' },
  ];
  current.tasks.push({ id: 'extra', text: 'Other task', area: 'Admin' });
  const source = structuredClone(current.plan.priorities[0].source);
  fixture.dayHistory['2026-12-01'] = {
    routines: [],
    tasks: [],
    inputs: { 'voice-work': false, 'spanish-speaking': 0 },
    note: 'Yesterday note',
    plan: {
      intention: '  Saved intention  ',
      priorities: [
        {
          id: 'past-linked',
          text: 'Original saved title',
          area: 'Creative practice',
          status: 'pending',
          source,
        },
        { id: 'past-standalone', text: 'An unfinished idea', status: 'pending' },
        { id: 'past-short', text: 'Short finished', status: 'short' },
        {
          id: 'past-missing',
          text: 'Missing task',
          status: 'pending',
          source: { ...source, id: 'missing', taskKey: 'missing' },
        },
      ],
    },
  };
  fixture.dayHistory['2026-11-30'] = {
    routines: [],
    tasks: [],
    inputs: {},
    plan: {
      intention: '',
      priorities: [{ id: 'duplicate', text: 'Older saved title', status: 'pending', source }],
    },
  };
  fixture.dayHistory['2026-11-29'] = {
    routines: [],
    tasks: [],
    inputs: {},
    focus: { text: 'Legacy Focus', status: 'done' },
  };
  for (const day of Object.values(fixture.dayHistory)) {
    for (const priority of day.plan?.priorities ?? []) priority.area ??= '';
  }
  return fixture;
}
function galleryFixture(now) {
  const fixture = migrationFixture(now);
  const area = fixture.areas[0];
  const gallery = area.cards.find((c) => c.id === 'gallery');
  gallery.appearance = 'compact';
  gallery.galleryFrame = 'landscape';
  gallery.galleryThumbnailSize = 'large';
  gallery.items[0].galleryCrop = { x: 22, y: 73 };
  gallery.items[0].singleCrop = { x: 81, y: 14 };
  gallery.items[0].detail = 'A literal <caption> & note';
  const single = area.cards.find((c) => c.id === 'photo');
  single.title = single.items[0].title;
  single.galleryFrame = 'portrait';
  single.items[0].singleCrop = { x: 81, y: 14 };
  for (const id of ['gallery', 'photo'])
    fixture.dashboard.cards.push({
      id: `${id}-pin`,
      type: 'pinned',
      areaId: area.id,
      cardId: id,
    });
  area.cards.push({
    id: 'empty-gallery',
    type: 'photos',
    title: 'Empty Gallery',
    photoUse: 'headshots',
    items: [],
    tabId: 'references',
  });
  area.cards.push({
    id: 'linked-gallery',
    type: 'photos',
    title: 'Linked photos',
    items: [],
    sharedPhotoId: 'gallery',
    tabId: 'references',
  });
  fixture.profile.areaId = area.id;
  fixture.pinboard.cards.push({
    id: 'independent-gallery',
    type: 'photos',
    title: 'Independent photos',
    items: [
      {
        id: 'link-only',
        title: 'Original only',
        detail: 'Link detail',
        url: 'https://example.org/photo',
      },
      { id: 'blank-photo', title: 'Blank', detail: '', url: '' },
    ],
  });
  fixture.areas
    .find((a) => a.id === 'relationships')
    .people[0].cards.push({
      id: 'person-gallery',
      type: 'photos',
      title: 'Person photos',
      items: [],
    });
  return fixture;
}
function mediaLibraryFixture() {
  const fixture = galleryFixture();
  fixture.media = [
    'gallery-media',
    'avatar-media',
    'link-media',
    'card-media',
    'unused-media',
    'unnamed-media',
  ].map((id, index) => ({
    id,
    title: index === 5 ? '' : index === 4 ? 'Unused <photo> & more' : id,
    image: 'data:image/jpeg;base64,' + Buffer.from(id).toString('base64'),
  }));
  fixture.areas[0].cards.find((c) => c.id === 'gallery').items[0].mediaId = 'gallery-media';
  fixture.profile.avatar = { mediaId: 'avatar-media', x: 50, y: 50, zoom: 100 };
  fixture.areas[0].links[0].visual = { mediaId: 'link-media' };
  fixture.areas[0].cards.find((c) => c.id === 'tiles').visual = { mediaId: 'card-media' };
  return fixture;
}
function peopleFixture() {
  const fixture = migrationFixture();
  const area = fixture.areas.find((entry) => entry.id === 'relationships');
  const sam = area.people[0];
  sam.obsidian = 'obsidian://open?vault=Example&file=People%2FSam';
  sam.birthday = { month: 2, day: 29, year: 2000 };
  sam.cards.find((card) => card.id === 'reminders').legacyReminderId = sam.id;
  sam.cards.push({
    id: 'second-reminders',
    type: 'tasks',
    title: 'Other reminders',
    items: [
      { id: 'second-open', text: 'Ask about opening night', done: false },
      { id: 'second-done', text: 'Send the script', done: true },
    ],
  });
  area.people = [
    { id: 'zoe', name: 'Zoë Martin', obsidian: '', cards: [] },
    sam,
    { id: 'ada / ñ', name: 'Ada <friend> & Co', obsidian: '', cards: [] },
  ];
  return fixture;
}
function nycFixture() {
  const fixture = migrationFixture();
  fixture.nycCategories = [
    { id: 'live', name: 'Live <arts>', visual: { icon: 'A' } },
    { id: 'learn', name: 'Learn', linkLayout: 'grid' },
    { id: 'empty', name: 'Empty category' },
  ];
  const entry = (id, section, extra = {}) => ({
    id,
    section,
    name: id,
    url: 'https://example.org/' + id,
    note: '',
    neighborhood: '',
    tags: '',
    flags: [],
    ...extra,
  });
  fixture.nyc = [
    entry('show', 'live', {
      name: 'Show <one> & more',
      note: 'Bring a friend <today>',
      neighborhood: 'Midtown',
      tags: 'Theatre',
      flags: ['nearby', 'free'],
      starred: true,
      visual: { icon: 'S' },
      schedules: [
        {
          repeat: 'daily',
          since: '2026-12-02',
          until: '2026-12-02',
          time: '13:00',
          endTime: '14:00',
          label: 'Matinee',
        },
        {
          repeat: 'daily',
          since: '2026-12-02',
          until: '2026-12-02',
          time: '18:00',
          endTime: '20:00',
          label: 'Evening show',
        },
        { repeat: 'daily', since: '2026-12-05', until: '2026-12-05', label: 'Weekend visit' },
      ],
    }),
    entry('walk', 'live', { name: 'Walk', flags: ['dropIn'], visual: { hideFavicon: true } }),
    entry('library', 'learn', { name: 'Library', flags: ['free'] }),
    entry('loose', 'unsorted', { name: 'Unsorted link', visual: { icon: 'U' } }),
  ];
  fixture.nycArchive = [
    entry('archived', 'learn', {
      name: 'Archived <link>',
      flags: ['nearby'],
      visual: { hideFavicon: true },
    }),
  ];
  fixture.nycLayout = {};
  return fixture;
}
function duplicateRoutineFixture() {
  const fixture = migrationFixture(new Date('2026-12-02T17:00:00Z'));
  const area = fixture.areas.find(({ id }) => id === 'sandbox-example');
  for (const id of ['routine-a', 'routine-b']) {
    area.cards.push({
      id,
      type: 'routine',
      title: 'Same routine',
      items: [{ id: 'shared-step', text: 'Same step', done: false }],
      tabId: 'work',
    });
  }
  area.cards
    .find(({ id }) => id === 'routine-a')
    .items.push({
      id: 'already-unique',
      text: 'A different step',
      done: false,
    });

  const saved = (cardId) => ({
    id: 'shared-step',
    text: 'Saved wording',
    area: 'Saved board',
    completionSource: {
      boardId: area.id,
      boardName: 'Saved board',
      cardId,
      cardName: 'Saved routine',
    },
  });
  fixture.focus = null;
  fixture.completions = {
    '2026-11-30': ['shared-step'],
    '2026-11-29': ['shared-step'],
    '2026-11-28': ['shared-step'],
  };
  fixture.dayHistory = {
    '2026-11-30': {
      tasks: [],
      inputs: {},
      routines: [saved('routine-b')],
      highlights: [
        {
          id: 'old-highlight',
          text: 'Saved highlight',
          source: { id: 'shared-step', kind: 'routine', label: 'Saved routine' },
        },
      ],
    },
    '2026-11-29': {
      tasks: [],
      inputs: {},
      routines: [
        saved('routine-a'),
        { id: 'shared-step', text: 'Unattributed snapshot', area: 'Saved board' },
      ],
    },
    '2026-12-02': {
      routines: [],
      tasks: [],
      inputs: {},
      plan: {
        intention: '',
        priorities: [
          {
            id: 'exact-focus',
            text: 'Same step',
            area: area.name,
            status: 'pending',
            source: {
              type: 'routine',
              id: 'shared-step',
              area: area.id,
              card: 'routine-a',
              occurrence: '2026-12-02',
            },
          },
          {
            id: 'ambiguous-focus',
            text: 'Old cardless link',
            area: area.name,
            status: 'pending',
            source: { type: 'routine', id: 'shared-step', area: area.id },
          },
        ],
      },
    },
  };
  return fixture;
}

module.exports = {
  duplicateRoutineFixture,
  nycFixture,
  peopleFixture,
  migrationFixture,
  linksFixture,
  readingFixture,
  historyFixture,
  galleryFixture,
  mediaLibraryFixture,
};
