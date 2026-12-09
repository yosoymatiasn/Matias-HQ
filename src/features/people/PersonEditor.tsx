import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PersonEditorHosts, PersonEditorSession } from '../../state/person-editor';
import {
  matchingPeople,
  personDetailKeys,
  personDetailLabels,
  personTextDetailLimits,
  type PersonDetail,
} from '../../domain/person-details';
import { Disclosure } from '../../components/editor/Disclosure';

export function PersonEditor({
  hosts,
  session,
  registerSubmit,
}: {
  hosts: PersonEditorHosts;
  session: PersonEditorSession;
  registerSubmit(callback: () => boolean): void;
}) {
  const { opening } = session;
  const { initial, roster } = opening;
  const [name, setName] = useState(initial.name);
  const matches = roster && !opening.editing ? matchingPeople(opening.people, name) : [];
  const areas = opening.areas.filter(({ id }) => id !== roster?.id || opening.editing);
  const areaCount = areas.filter(({ id }) => initial.areaIds?.includes(id)).length;
  const details = useRef<HTMLDetailsElement>(null);
  const [enabled, setEnabled] = useState<ReadonlySet<PersonDetail>>(
    () => new Set(opening.enabledDetails),
  );
  const [removed, setRemoved] = useState<ReadonlySet<PersonDetail>>(() => new Set());
  const pendingFocus = useRef('');
  useLayoutEffect(() => {
    if (!pendingFocus.current) return;
    details.current?.querySelector<HTMLElement>(pendingFocus.current)?.focus();
    pendingFocus.current = '';
  }, [enabled]);
  useLayoutEffect(() => {
    registerSubmit(() => {
      const read = (name: string) =>
        hosts.fields.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`)
          ?.value ?? '';
      const result = session.commit({
        name: read('personName'),
        month: read('birthMonth'),
        day: read('birthDay'),
        year: read('birthYear'),
        basedIn: read('basedIn'),
        connection: read('connection'),
        areaIds: [
          ...hosts.fields.querySelectorAll<HTMLInputElement>('[name="personAreaIds"]:checked'),
        ].map(({ value }) => value),
      });
      if (result.error) details.current!.open = true;
      return result.ok;
    });
    return () => registerSubmit(() => false);
  }, [hosts.fields, registerSubmit, session]);

  function toggleDetail(key: PersonDetail, add: boolean) {
    const next = new Set(enabled);
    if (add) {
      next.add(key);
      pendingFocus.current = `[data-person-detail="${key}"] :is(input, select)`;
    } else {
      next.delete(key);
      setRemoved(new Set(removed).add(key));
      pendingFocus.current = `[data-add-person-detail="${key}"]`;
    }
    setEnabled(next);
  }

  return (
    <>
      {roster && !opening.editing && (
        <p className="person-roster-context">
          Adding to <strong>{roster.name}</strong>
        </p>
      )}
      <label>
        Name
        <input
          name="personName"
          defaultValue={initial.name}
          required
          maxLength={250}
          onInput={(event) => setName(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && matches.length > 0) event.preventDefault();
          }}
        />
      </label>
      {roster && matches.length > 0 && (
        <section className="person-existing-results" aria-label="Existing people">
          <p>Existing people</p>
          <ul>
            {matches.map((person) => (
              <li key={person.id}>
                <span>
                  <strong>{person.name}</strong>
                  <small>{person.areaNames.join(', ') || 'No Area'}</small>
                </span>
                <button
                  type="submit"
                  className="text-button"
                  data-person-existing={person.id}
                  disabled={person.inRoster}
                  formNoValidate
                  aria-label={
                    person.inRoster ? undefined : 'Add ' + person.name + ' to ' + roster.name
                  }
                >
                  {person.inRoster ? 'Already in ' + roster.name : 'Add to ' + roster.name}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Disclosure label="Optional details" summary={opening.summary} detailsRef={details}>
        {personDetailKeys
          .filter((key) => enabled.has(key))
          .map((key) => (
            <div className="person-detail" data-person-detail={key} key={key}>
              {key === 'birthday' ? (
                <fieldset className="person-birthday-fields">
                  <legend>Birthday</legend>
                  <label>
                    Month
                    <select name="birthMonth" defaultValue={removed.has(key) ? '' : initial.month}>
                      <option value="">—</option>
                      {opening.months.map((label, index) => (
                        <option key={label} value={index + 1}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Day
                    <input
                      type="number"
                      name="birthDay"
                      min={1}
                      max={31}
                      defaultValue={removed.has(key) ? '' : initial.day}
                    />
                  </label>
                  <label>
                    Year (optional)
                    <input
                      type="number"
                      name="birthYear"
                      min={1}
                      max={9999}
                      defaultValue={removed.has(key) ? '' : initial.year}
                    />
                  </label>
                </fieldset>
              ) : (
                <label>
                  {personDetailLabels[key]}
                  <input
                    name={key}
                    defaultValue={removed.has(key) ? '' : initial[key]}
                    maxLength={personTextDetailLimits[key]}
                  />
                </label>
              )}
              <button
                type="button"
                className="text-button"
                aria-label={`Remove ${personDetailLabels[key].toLowerCase()}`}
                data-remove-person-detail={key}
                onClick={() => toggleDetail(key, false)}
              >
                Remove
              </button>
            </div>
          ))}
        <div className="person-detail-choices">
          {personDetailKeys
            .filter((key) => !enabled.has(key))
            .map((key) => (
              <button
                key={key}
                type="button"
                className="text-button"
                data-add-person-detail={key}
                onClick={() => toggleDetail(key, true)}
              >
                Add {personDetailLabels[key].toLowerCase()}
              </button>
            ))}
        </div>
      </Disclosure>
      {areas.length > 0 && (
        <Disclosure label="Area membership" summary={areaCount ? String(areaCount) : undefined}>
          <fieldset className="person-area-options" aria-label="Area membership">
            {areas.map(({ id, name }) => (
              <label key={id}>
                <input
                  type="checkbox"
                  name="personAreaIds"
                  value={id}
                  defaultChecked={initial.areaIds?.includes(id)}
                />
                {name}
              </label>
            ))}
          </fieldset>
        </Disclosure>
      )}
      {opening.editing &&
        createPortal(
          <button
            type="button"
            className="text-button nyc-delete"
            data-delete-person=""
            onClick={() => void session.remove()}
          >
            Delete person
          </button>,
          hosts.secondary,
        )}
    </>
  );
}
