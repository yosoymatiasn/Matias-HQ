const { migrationFixture } = require('./fixtures.cjs');
function organizerFixture() {
  const f = migrationFixture();
  f.areaGroups = [
    { id: 'practice', name: 'Practice', collapsed: false },
    { id: 'personal', name: 'Personal', collapsed: true },
  ];
  f.areas[0].groupId = 'practice';
  f.areas.find((a) => a.id === 'spanish').groupId = 'practice';
  f.areas.find((a) => a.id === 'relationships').groupId = 'personal';
  delete f.areas.find((a) => a.id === 'routines').groupId;
  return f;
}
module.exports = { organizerFixture };
