import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, RefObject } from 'react';
import { normalizeSearchText } from '../../domain/search-text';

interface Destination {
  readonly value: string;
  readonly label: string;
}

export function FocusDestinationPicker({
  destinations,
  field,
}: {
  destinations: readonly Destination[];
  field: RefObject<HTMLInputElement | null>;
}) {
  const panelId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLUListElement>(null);
  const [selected, setSelected] = useState(destinations[0]?.value ?? '');
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const selectedLabel = destinations.find(({ value }) => value === selected)?.label;
  const terms = normalizeSearchText(query).split(/\s+/);
  const matches = destinations.filter(({ label }) => {
    const text = normalizeSearchText(label);
    return terms.every((term) => text.includes(term));
  });

  useLayoutEffect(() => {
    if (expanded) search.current?.focus();
  }, [expanded]);

  function close() {
    setExpanded(false);
    setQuery('');
    trigger.current?.focus();
  }

  function choose(value: string) {
    setSelected(value);
    close();
  }

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (!expanded || event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }

    const fromSearch = event.target === search.current;
    if (event.key === 'Enter' && fromSearch) {
      event.preventDefault();
      if (matches[0]) choose(matches[0].value);
      return;
    }

    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const buttons = Array.from(results.current?.querySelectorAll('button') ?? []);
    const current = buttons.findIndex((button) => button === event.target);
    if (!fromSearch && current < 0) return;
    event.preventDefault();
    const next = current + (event.key === 'ArrowDown' ? 1 : -1);
    if (current === 0 && next < 0) search.current?.focus();
    else buttons[next]?.focus();
  }

  return (
    <div className="focus-destination" onKeyDown={handleKeys}>
      <input ref={field} type="hidden" name="taskList" value={selected} />
      <button
        ref={trigger}
        type="button"
        className="focus-destination-trigger"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => (expanded ? close() : setExpanded(true))}
      >
        <span>Save to</span>
        <strong>{selectedLabel}</strong>
      </button>
      <div id={panelId} hidden={!expanded}>
        {expanded && (
          <>
            <label>
              Search task lists
              <input
                ref={search}
                type="search"
                autoComplete="off"
                value={query}
                onChange={(event) => setQuery(event.currentTarget.value)}
              />
            </label>
            {matches.length > 0 ? (
              <ul ref={results} className="focus-destination-results" aria-label="Task lists">
                {matches.map(({ value, label }) => (
                  <li key={value}>
                    <button
                      type="button"
                      className="focus-destination-option"
                      aria-pressed={value === selected}
                      onClick={() => choose(value)}
                    >
                      {label}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty" role="status">
                No matching task lists.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
