import type { UpcomingControls } from '../../state/upcoming-filters';
import { Fragment, useLayoutEffect, useRef, useState } from 'react';
import type { UpcomingKind, UpcomingSources } from '../../state/card-settings';

export function UpcomingSettings({
  session,
  creation = false,
}: {
  session: UpcomingControls;
  creation?: boolean;
}) {
  const initial = session.initial.upcoming!;
  const [sources, setSources] = useState<UpcomingSources>(initial.sources);
  const [days, setDays] = useState(initial.days);
  const initiallyEmpty = initial.sources.tasks === null && initial.sources.nyc === null;
  const [error, setError] = useState(initiallyEmpty ? 'Add a source to continue.' : '');
  const [open, setOpen] = useState<Partial<Record<UpcomingKind, boolean>>>({});
  const focus = useRef<{ kind: UpcomingKind; choice?: string } | null>(null);
  const controls = useRef<HTMLDivElement>(null);
  const description = session.describeUpcoming(sources, days);
  useLayoutEffect(() => {
    const target = focus.current;
    if (!target) return;
    const source = controls.current?.querySelector(`[data-upcoming-source-kind="${target.kind}"]`);
    const element = source
      ? target.choice === undefined
        ? source.querySelector('summary')
        : [...source.querySelectorAll<HTMLInputElement>('[data-upcoming-choice]')].find(
            (input) => input.value === target.choice,
          )
      : controls.current?.querySelector('[data-upcoming-add-source]');
    (element as HTMLElement | undefined)?.focus({ preventScroll: true });
    focus.current = null;
  }, [sources]);
  const update = (next: UpcomingSources, kind: UpcomingKind, choice?: string) => {
    if (!creation && next.tasks === null && next.nyc === null) {
      setError('Add another source before removing this one.');
      return;
    }
    if (!session.changeUpcoming(next, days)) return;
    setError(next.tasks === null && next.nyc === null ? 'Add a source to continue.' : '');
    setSources(next);
    if (next[kind] !== null) setOpen((previous) => ({ ...previous, [kind]: true }));
    focus.current = { kind, choice };
  };
  const choose = (kind: UpcomingKind, value: string, checked: boolean) => {
    const current = sources[kind] ?? [];
    const selected = value
      ? checked
        ? [...current, JSON.parse(value)]
        : current.filter((item) => JSON.stringify(item) !== value)
      : [];
    update({ ...sources, [kind]: checked || selected.length ? selected : null }, kind, value);
  };
  return (
    <details
      className="editor-disclosure upcoming-view-settings"
      data-upcoming-source-picker
      open={creation || initiallyEmpty || undefined}
    >
      <summary>
        <span className="upcoming-view-label">What’s shown</span>
        <span className="editor-disclosure-value" data-upcoming-summary>
          {sources.tasks === null && sources.nyc === null
            ? 'Add a source'
            : description.summary.map((part, index) => (
                <Fragment key={index}>
                  {index > 0 && '\u00a0· '}
                  <span>{part}</span>
                </Fragment>
              ))}
        </span>
      </summary>
      <div className="editor-disclosure-body">
        <fieldset className="upcoming-sources">
          <legend className="visually-hidden">Sources</legend>
          <input type="hidden" name="upcomingSources" value={JSON.stringify(sources)} />
          <div className="upcoming-source-controls" data-upcoming-source-controls ref={controls}>
            {description.groups
              .filter((group) => sources[group.kind] !== null)
              .map((group) => (
                <details
                  className="editor-disclosure upcoming-source-options"
                  data-upcoming-source-kind={group.kind}
                  key={group.kind}
                  open={open[group.kind] ?? false}
                  onToggle={(event) => {
                    const value = event.currentTarget.open;
                    setOpen((previous) =>
                      previous[group.kind] === value
                        ? previous
                        : { ...previous, [group.kind]: value },
                    );
                  }}
                >
                  <summary>
                    <span className="upcoming-source-name">{group.label}</span>
                    <span className="editor-disclosure-value">{group.selection}</span>
                  </summary>
                  <fieldset className="upcoming-source-choices" aria-label={`${group.label} scope`}>
                    {[{ value: '', label: group.all }, ...group.options].map((option) => (
                      <label key={option.value}>
                        <input
                          type="checkbox"
                          data-upcoming-choice
                          value={option.value}
                          checked={
                            option.value
                              ? sources[group.kind]!.some(
                                  (item) => JSON.stringify(item) === option.value,
                                )
                              : sources[group.kind]!.length === 0
                          }
                          onChange={(event) =>
                            choose(group.kind, option.value, event.currentTarget.checked)
                          }
                        />{' '}
                        {option.label}
                      </label>
                    ))}
                  </fieldset>
                  <button
                    type="button"
                    className="text-button"
                    data-remove-upcoming-source
                    onClick={() => update({ ...sources, [group.kind]: null }, group.kind)}
                  >
                    Remove from card
                  </button>
                </details>
              ))}
            {description.groups.some((group) => sources[group.kind] === null) && (
              <select
                className="upcoming-add-source"
                data-upcoming-add-source
                aria-label="Add source"
                value=""
                onChange={(event) => {
                  const [kind, scope] = JSON.parse(event.currentTarget.value);
                  update({ ...sources, [kind]: scope }, kind);
                }}
              >
                <option value="" disabled>
                  + Add source
                </option>
                {description.groups
                  .filter((group) => sources[group.kind] === null)
                  .map((group) => (
                    <optgroup label={group.label} key={group.kind}>
                      {[{ value: '', label: group.all }, ...group.options].map((option) => (
                        <option
                          key={option.value}
                          value={JSON.stringify([
                            group.kind,
                            option.value ? [JSON.parse(option.value)] : [],
                          ])}
                        >
                          {group.label} · {option.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
              </select>
            )}
          </div>
          <p className="quiet-message upcoming-error" data-upcoming-error role="status">
            {error}
          </p>
        </fieldset>
        <div className="upcoming-range">
          <span id="upcoming-days-label">Days ahead</span>
          <div
            className="upcoming-range-options"
            role="group"
            aria-labelledby="upcoming-days-label"
          >
            {initial.windows.map((value) => (
              <label key={value}>
                <input
                  className="visually-hidden"
                  type="radio"
                  name="upcomingDays"
                  value={value}
                  aria-label={`${value} days`}
                  checked={days === value}
                  onChange={() => {
                    if (session.changeUpcoming(sources, value)) {
                      setDays(value);
                      setError(
                        sources.tasks === null && sources.nyc === null
                          ? 'Add a source to continue.'
                          : '',
                      );
                    }
                  }}
                />
                <span>{value}</span>
              </label>
            ))}
          </div>
        </div>
      </div>
    </details>
  );
}
