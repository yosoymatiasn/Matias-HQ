import { useState } from 'react';
import type { NotesServices } from './services';
import type { CardFeatureProps } from '../../state/contracts';
import { useNote } from '../../state/use-note';
import { useNoteSyncVersions } from '../../state/note-sync-versions';

/** The card body owns note editing; its frame owns the title, settings and grip. */
export function NotesCard({ bridge, source }: CardFeatureProps<NotesServices>) {
  const note = useNote(bridge, source.ownerId, source.cardId);
  const savedVersions = useNoteSyncVersions(source.ownerId, source.cardId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!note) return null;
  return (
    <>
      <textarea
        className="portal-note inline-text-edit"
        rows={note.rows}
        data-inline-note={source.ownerId}
        data-card={source.cardId}
        aria-label={note.label}
        placeholder="Add a note…"
        value={note.text}
        readOnly={savedVersions.length > 0}
        onChange={(event) =>
          bridge.updateNote(source.ownerId, source.cardId, event.currentTarget.value)
        }
      />
      {savedVersions.map((version) => (
        <details className="note-sync-versions" key={version.id}>
          <summary>We saved both versions</summary>
          <dl>
            <div>
              <dt>Synced note</dt>
              <dd>{version.syncedText || 'Empty note'}</dd>
            </div>
            <div>
              <dt>Your saved edit</dt>
              <dd>{version.text || 'Empty note'}</dd>
            </div>
          </dl>
          <p>
            {version.pending
              ? 'Another edit to this note is waiting to sync.'
              : 'Choose a version to edit the note again.'}
          </p>
          <div className="note-sync-actions">
            {[true, false].map((useDeviceEdit) => (
              <button
                type="button"
                className="text-button"
                disabled={busy || version.pending}
                key={String(useDeviceEdit)}
                onClick={() => {
                  setBusy(true);
                  setError('');
                  void version
                    .choose(useDeviceEdit)
                    .catch((failure: unknown) =>
                      setError(
                        failure instanceof Error ? failure.message : 'Could not choose a version.',
                      ),
                    )
                    .finally(() => setBusy(false));
                }}
              >
                {useDeviceEdit ? 'Use my edit' : 'Keep synced note'}
              </button>
            ))}
          </div>
          {error && <p role="alert">{error}</p>}
        </details>
      ))}
    </>
  );
}
