import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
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
    group = useRef<HTMLSelectElement>(null),
    people = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    registerSubmit(() =>
      session.commit({
        name: name.current!.value,
        description: description.current?.value ?? '',
        icon: icon.current?.value ?? '',
        groupId: group.current?.value ?? '',
        includePeople: people.current?.checked ?? false,
      }),
    );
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
        />
      </label>
      {opening.editing ? (
        details
      ) : (
        <>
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
      ) : opening.includePeople ? (
        <div className="portal-detail-options">
          <label>
            <input ref={people} type="checkbox" name="includePeople" />
            <span>Include a People directory</span>
          </label>
        </div>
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
