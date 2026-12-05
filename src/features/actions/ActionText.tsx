import type { ActionsServices } from './services';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import type { ActionSource, ActionTextField, ActionTextSnapshot } from '../../state/action-text';

function TextField({
  bridge,
  source,
  data,
  field,
}: {
  bridge: ActionsServices;
  source: ActionSource;
  data: ActionTextSnapshot;
  field: ActionTextField;
}) {
  const [editing, setEditing] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const detach = useRef<(() => void) | undefined>(undefined);
  const focusAfterEdit = useRef(false);
  const note = field === 'notes';
  const value = data[field];
  useEffect(() => () => detach.current?.(), []);
  const previousEditing = useRef(editing);
  useLayoutEffect(() => {
    if (previousEditing.current === editing) return;
    previousEditing.current = editing;
    if (editing && input.current) {
      input.current.focus({ preventScroll: true });
      input.current.setSelectionRange(input.current.value.length, input.current.value.length);
    } else if (focusAfterEdit.current) {
      focusAfterEdit.current = false;
      // Clearing a note removes its button; the row title is the retained fallback.
      (
        (note && !value.trim() ? null : button.current) ??
        input.current
          ?.closest('[data-task-row]')
          ?.querySelector<HTMLButtonElement>('.task-row-title')
      )?.focus({ preventScroll: true });
    }
  }, [editing, note, value]);
  const begin = () => {
    detach.current = bridge.attachActionTextEdit(({ cancel, restoreFocus, rendering }) => {
      if (!cancel && input.current)
        bridge.commitActionText(source, field, input.current.value, value, rendering);
      focusAfterEdit.current = Boolean(restoreFocus);
      setEditing(false);
    });
    input.current!.value = value;
    setEditing(true);
  };
  // Keep the input ref available through note removal so focus can return to the title.
  return (
    <div
      className="task-text-editor"
      data-task-field={field}
      data-editing={editing ? '' : undefined}
      hidden={note && !value.trim() && !editing}
    >
      <button
        ref={button}
        type="button"
        className={note ? 'task-note-preview' : 'task-row-title'}
        data-edit-task-text=""
        data-reorder-button={note ? undefined : ''}
        aria-keyshortcuts={note ? undefined : 'Alt+ArrowUp Alt+ArrowDown'}
        aria-label={`Edit ${note ? 'note for' : 'title of'} ${data.text}`}
        onClick={(event) => {
          event.stopPropagation();
          begin();
        }}
      >
        {note ? value.replace(/\s+/g, ' ').trim() : value}
      </button>
      <textarea
        ref={input}
        className="task-text-input inline-text-edit"
        rows={note ? 2 : 1}
        maxLength={note ? 5000 : 250}
        aria-label={`${source.type === 'routine' ? 'Step' : 'Task'} ${note ? 'note' : 'title'}`}
        hidden={!editing}
        onBlur={() => {
          if (editing) bridge.finishActionTextEdit();
        }}
        onKeyDown={(event) => {
          if (
            event.nativeEvent.isComposing ||
            (event.key !== 'Escape' &&
              !(event.key === 'Enter' && (!note || event.metaKey || event.ctrlKey)))
          )
            return;
          event.preventDefault();
          event.stopPropagation();
          bridge.finishActionTextEdit({ cancel: event.key === 'Escape', restoreFocus: true });
        }}
      />
    </div>
  );
}

/** Text only: checkbox, dates, links, music, Reading and details retain their own owners. */
export function ActionText({ bridge, source }: { bridge: ActionsServices; source: ActionSource }) {
  const read = useCallback(() => bridge.getActionText(source), [bridge, source]);
  const data = useSyncExternalStore(bridge.subscribe, read);
  if (!data) return null;
  return (
    <>
      <TextField bridge={bridge} source={source} data={data} field="text" />
      <TextField bridge={bridge} source={source} data={data} field="notes" />
    </>
  );
}
