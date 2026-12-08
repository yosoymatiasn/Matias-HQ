import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { PersonEditorHosts, PersonEditorSession } from '../../state/person-editor';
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
  const name = useRef<HTMLInputElement>(null);
  const referenceLink = useRef<HTMLInputElement>(null);
  const month = useRef<HTMLSelectElement>(null);
  const day = useRef<HTMLInputElement>(null);
  const year = useRef<HTMLInputElement>(null);
  const details = useRef<HTMLDetailsElement>(null);
  useLayoutEffect(() => {
    registerSubmit(() => {
      const result = session.commit({
        name: name.current!.value,
        referenceLink: referenceLink.current!.value,
        month: month.current!.value,
        day: day.current!.value,
        year: year.current!.value,
      });
      if (result.error) details.current!.open = true;
      return result.ok;
    });
    return () => registerSubmit(() => false);
  }, [registerSubmit, session]);
  return (
    <>
      <label>
        Name
        <input ref={name} name="personName" defaultValue={initial.name} required maxLength={250} />
      </label>
      <Disclosure label="Birthday and links" summary={opening.summary} detailsRef={details}>
        <fieldset className="person-birthday-fields">
          <legend>Birthday</legend>
          <label>
            Month
            <select ref={month} name="birthMonth" defaultValue={initial.month}>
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
              ref={day}
              type="number"
              name="birthDay"
              min={1}
              max={31}
              defaultValue={initial.day}
            />
          </label>
          <label>
            Year
            <input
              ref={year}
              type="number"
              name="birthYear"
              min={1}
              max={9999}
              defaultValue={initial.year}
            />
          </label>
        </fieldset>
        <label>
          Reference link
          <input
            ref={referenceLink}
            type="text"
            name="personReference"
            defaultValue={initial.referenceLink}
            maxLength={500}
          />
        </label>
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
