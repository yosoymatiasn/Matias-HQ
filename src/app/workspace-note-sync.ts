import { changedNoteText } from '../persistence/workspace-record-merge';
import type { WorkspaceRecordSession } from '../persistence/workspace-record-session';
import { RELATIONSHIPS_ID } from '../domain/people-routes';
import { personURL } from '../runtime/people.js';
import { DASHBOARD_PORTAL_ID } from '../runtime/portal-cards.js';
import { PINBOARD_ROUTE } from '../runtime/pinboard.js';
import { publishNoteSyncVersions } from '../state/note-sync-versions';
import type { NoteSyncVersion } from '../state/note-sync-versions';

function ownerFor(path: string[]) {
  if (path.length === 1 && path[0] === 'dashboard') return DASHBOARD_PORTAL_ID;
  if (path.length === 1 && path[0] === 'pinboard') return PINBOARD_ROUTE;
  if (path[0] !== 'areas') return;
  if (path.length === 2) return path[1];
  if (path.length === 4 && path[1] === RELATIONSHIPS_ID && path[2] === 'people')
    return personURL(path[3]);
}

export function mountWorkspaceNoteSync(session: WorkspaceRecordSession) {
  let last: NoteSyncVersion[] = [];
  function refresh() {
    const notes = new Map<string, NoteSyncVersion>();
    for (const { mutation, reason } of session.savedEdits() ?? []) {
      if (reason || mutation.replacement || mutation.changes.length !== 1) continue;
      const [edit] = mutation.changes;
      const path = edit.key.startsWith('[') ? (JSON.parse(edit.key) as string[]) : [];
      const isCard = path.at(-2) === 'cards';
      const ownerId = ownerFor(isCard ? path.slice(0, -2) : path);
      if (!ownerId) continue;
      const cardId = isCard ? path.at(-1)! : 'notes';
      const field = isCard ? 'note' : 'notes';
      const text = changedNoteText(edit.previous, edit.value, field);
      const synced = session.syncedNote(edit.key, field);
      if (text === undefined || !synced) continue;
      notes.set(edit.key, {
        id: mutation.operationId,
        ownerId,
        cardId,
        text,
        syncedText: synced.text,
        syncedVersion: synced.version,
        pending: synced.pending,
        choose: (useDeviceEdit) =>
          session.resolveSavedNote(
            mutation.operationId,
            edit.key,
            field,
            synced.version,
            useDeviceEdit,
          ),
      });
    }
    const current = [...notes.values()];
    if (
      current.length === last.length &&
      current.every(
        (entry, index) =>
          entry.id === last[index].id &&
          entry.syncedVersion === last[index].syncedVersion &&
          entry.pending === last[index].pending,
      )
    )
      return;
    last = current;
    publishNoteSyncVersions(current);
  }
  refresh();
  const unsubscribe = session.subscribe(refresh);
  window.addEventListener(
    'pagehide',
    () => {
      unsubscribe();
      publishNoteSyncVersions([]);
    },
    { once: true },
  );
}
