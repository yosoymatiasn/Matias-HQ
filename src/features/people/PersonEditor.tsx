import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PersonEditorHosts, PersonEditorSession } from '../../state/person-editor';
import {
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
  const { initial } = opening;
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
      <label>
        Name
        <input name="personName" defaultValue={initial.name} required maxLength={250} />
      </label>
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
