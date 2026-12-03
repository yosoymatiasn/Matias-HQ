const { openHq } = require('./hq.cjs');

// Synthetic data only: this never opens the user's browser storage.
function migrationFixture() {
  const hq = openHq();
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
module.exports = { migrationFixture, linksFixture, readingFixture, historyFixture };
