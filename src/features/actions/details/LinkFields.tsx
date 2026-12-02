import { useRef, useState, useLayoutEffect } from 'react';
import type { ActionDetailsDraft } from '../../../state/action-details';
export function LinkFields({
  initial,
  error,
}: {
  initial: ActionDetailsDraft['links'];
  error: boolean;
}) {
  const nextKey = useRef(initial.length);
  const [rows, setRows] = useState(() => initial.map((link, key) => ({ ...link, key })));
  const host = useRef<HTMLDivElement>(null),
    add = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<number | 'add' | undefined>(undefined);
  useLayoutEffect(() => {
    const key = pendingFocus.current;
    if (key === undefined) return;
    if (key === 'add') add.current?.focus();
    else host.current?.querySelector<HTMLInputElement>(`[data-link-key="${key}"] input`)?.focus();
    pendingFocus.current = undefined;
  }, [rows]);
  return (
    <fieldset className="task-links-editor">
      <legend>Links</legend>
      <div ref={host} data-task-link-rows>
        {rows.map((row, index) => (
          <div key={row.key} className="task-link-fields" data-task-link data-link-key={row.key}>
            <label>
              Label
              <input
                data-task-link-name
                defaultValue={row.name}
                maxLength={250}
                placeholder="e.g. Transcript"
              />
            </label>
            <label>
              Address
              <input
                data-task-link-url
                defaultValue={row.url}
                inputMode="url"
                placeholder="https://…"
              />
            </label>
            <button
              type="button"
              className="portal-icon-button"
              data-remove-task-link
              aria-label="Remove link"
              onClick={() => {
                pendingFocus.current = (rows[index + 1] ?? rows[index - 1])?.key ?? 'add';
                setRows(rows.filter((r) => r.key !== row.key));
              }}
            >
              ×
            </button>
          </div>
        ))}
      </div>
      <button
        ref={add}
        className="text-button"
        type="button"
        data-add-task-link
        onClick={() => {
          const key = nextKey.current++;
          pendingFocus.current = key;
          setRows([...rows, { key, name: '', url: '' }]);
        }}
      >
        + Add link
      </button>
      <p className="quiet-message task-links-error" data-task-links-error role="alert">
        {error ? 'Enter a label and a web or Obsidian address for each link.' : ''}
      </p>
    </fieldset>
  );
}
