import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { hqBeta } from '../../domain/release-mode';
import type { AreaEditorHosts, AreaEditorSession } from '../../state/area-editor';
export function AreaEditor({
  hosts,
  session,
  registerSubmit,
}: {
  hosts: AreaEditorHosts;
  session: AreaEditorSession;
  registerSubmit(callback: () => boolean): void;
}) {
  const { opening } = session;
  const name = useRef<HTMLInputElement>(null),
    description = useRef<HTMLInputElement>(null),
    icon = useRef<HTMLInputElement>(null),
    group = useRef<HTMLSelectElement>(null);
  const [nameError, setNameError] = useState('');
  useLayoutEffect(() => {
    registerSubmit(() => {
      const result = session.commit({
        name: name.current!.value,
        description: description.current?.value ?? '',
        icon: icon.current?.value ?? '',
        groupId: group.current?.value ?? '',
      });
      if (result.nameError) {
        setNameError(result.nameError);
        name.current?.focus();
      }
      return result.ok;
    });
    return () => registerSubmit(() => false);
  }, [session, registerSubmit]);
  if (opening.kind === 'tab')
    return (
      <>
        <label>
          Tab name
          <input ref={name} name="tabTitle" maxLength={250} required autoFocus />
        </label>
        {opening.addPeopleTab && (
          <button
            type="button"
            className="text-button area-people-action"
            onClick={() => session.addPeopleTab()}
          >
            Add People tab
          </button>
        )}
      </>
    );
  const details = (
    <>
      <label>
        Description
        <input
          type="text"
          ref={description}
          name="description"
          maxLength={500}
          defaultValue={opening.initial.description}
        />
      </label>
      <label>
        Symbol
        <input ref={icon} name="icon" maxLength={500} defaultValue={opening.initial.icon} />
      </label>
    </>
  );
  return (
    <>
      <label>
        Name
        <input
          ref={name}
          name="name"
          defaultValue={opening.initial.name}
          required
          maxLength={250}
          aria-describedby="area-name-error"
          aria-invalid={nameError ? true : undefined}
          onInput={() => setNameError('')}
        />
      </label>
      <p className="area-name-error" id="area-name-error" role="alert">
        {nameError}
      </p>
      {opening.editing ? (
        details
      ) : (
        <>
          {hqBeta && (
            <p className="quiet-message">Starts with a routine, checklist, links, and a note.</p>
          )}
          {opening.groups.length ? (
            <label>
              Group
              <select ref={group} className="area-group-picker" name="areaGroup" defaultValue="">
                <option value="">No group</option>
                {opening.groups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <details className="area-create-options">
            <summary>More options</summary>
            {details}
          </details>
        </>
      )}
      {opening.editing ? (
        <button
          type="button"
          className="text-button nyc-delete"
          data-delete-area=""
          onClick={() => void session.remove()}
        >
          Delete this area
        </button>
      ) : null}
      {opening.addTab
        ? createPortal(
            <button
              type="button"
              className="text-button"
              data-edit="new-tab"
              data-react-area-button=""
              onClick={() => session.addTab()}
            >
              Add tab…
            </button>,
            hosts.secondary,
          )
        : null}
    </>
  );
}
