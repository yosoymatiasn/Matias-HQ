import { useLayoutEffect, useRef, useState } from 'react';
import type { DevPanelCommands } from '../../state/dev-panel';

/** Each explicit opening owns its draft; unrelated store updates do not reset it. */
export function DevBoardForm({
  open,
  initialBoard,
  initialError,
  focusOnMount,
  commands,
  close,
}: {
  open: boolean;
  initialBoard: string;
  initialError: string;
  focusOnMount: boolean;
  commands: DevPanelCommands;
  close(): void;
}) {
  const boardInput = useRef<HTMLInputElement>(null);
  const [board, setBoard] = useState(initialBoard);
  const [error, setError] = useState(initialError);
  useLayoutEffect(() => {
    if (focusOnMount) boardInput.current?.focus();
  }, [focusOnMount]);
  return (
    <form
      className="dev-board-form"
      id="dev-board-form"
      autoComplete="off"
      data-dev-board-form=""
      hidden={!open}
      onSubmit={(e) => {
        e.preventDefault();
        if (!commands.saveBoard(board)) {
          setError('Paste a link to a Trello board.');
          boardInput.current?.focus();
          return;
        }
        close();
        commands.status('Trello link saved.');
      }}
    >
      <label htmlFor="dev-board-url">Trello board URL</label>
      <input
        ref={boardInput}
        id="dev-board-url"
        type="url"
        name="board"
        maxLength={500}
        placeholder="https://trello.com/b/…"
        aria-describedby="dev-board-error"
        value={board}
        onChange={(e) => setBoard(e.target.value)}
      />
      <div className="dev-board-actions">
        <button
          type="button"
          className="text-button"
          data-dev-board-cancel=""
          onClick={() => {
            close();
          }}
        >
          Cancel
        </button>
        <button type="submit" className="primary">
          Save
        </button>
      </div>
      <p className="quiet-message" id="dev-board-error" data-dev-board-error="" role="status">
        {error}
      </p>
    </form>
  );
}
