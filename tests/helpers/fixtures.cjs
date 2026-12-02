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

module.exports = { migrationFixture };
