// Read-only People projections reuse the native domain and presentation helpers.
const peopleViewSnapshots = new Map();
function peopleViewTarget(host) {
  return Object.freeze({
    kind: host.dataset.peopleView,
    personId: host.dataset.personId,
    restoreId: state.restoreId,
  });
}
function readPeopleView(target) {
  if (target.restoreId !== state.restoreId) return null;
  const area = relationshipsArea();
  if (!area) return null;
  let projection;
  if (target.kind === 'directory') {
    projection = { kind: 'directory', people: peopleDirectoryEntries(area) };
  } else if (target.kind === 'profile') {
    const person = personById(target.personId);
    if (!person) return null;
    projection = { kind: 'profile', ...personMetadata(person) };
  } else return null;
  return cacheActionRowProjection(peopleViewSnapshots, JSON.stringify(target), projection);
}
function addPersonFromDirectory(target) {
  if (target.kind === 'directory' && readPeopleView(target)) editPerson();
}
function restorePeopleView(host, target) {
  const data = readPeopleView(target);
  host.innerHTML = !data
    ? ''
    : data.kind === 'directory'
      ? peopleDirectoryContents(data.people)
      : personMetadataContents(data);
}
