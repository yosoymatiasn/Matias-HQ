import { useState } from 'react';
import type { TaskNotesSession } from '../../state/task-notes';
export function TaskNotes({ session }: { session: TaskNotesSession }) {
  const [notes, setNotes] = useState(session.opening.notes);
  return (
    <>
      <div className="task-notes-heading">
        <div>
          <h2 id="task-notes-title">Notes</h2>
          <p data-task-notes-name="">{session.opening.name}</p>
        </div>
        <form method="dialog">
          <button type="submit" className="portal-icon-button" aria-label="Close task notes">
            ×
          </button>
        </form>
      </div>
      <textarea
        data-task-notes-input=""
        aria-label="Task notes"
        rows={5}
        maxLength={5000}
        placeholder="Jot something down…"
        autoFocus
        value={notes}
        onChange={(event) => {
          setNotes(event.currentTarget.value);
          session.update(event.currentTarget.value);
        }}
      />
    </>
  );
}
