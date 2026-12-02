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
module.exports = { migrationFixture, linksFixture, readingFixture };
