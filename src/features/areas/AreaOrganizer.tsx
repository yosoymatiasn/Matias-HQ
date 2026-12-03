import type { AreasServices } from './services';
import { createPortal } from 'react-dom';

import type {
  AreaOrganizerView,
  AreaOrganizerAction,
  OrganizerItem,
} from '../../state/area-organizer';
export function AreaOrganizer({
  bridge,
  view,
}: {
  bridge: AreasServices;
  view: AreaOrganizerView;
}) {
  const groups = view.sections.slice(0, -1);
  const run = (action: AreaOrganizerAction, id?: string, value?: string) =>
    bridge.areaOrganizerAction(view.token, action, id, value);
  const expanded = (kind: string, id: string) =>
    view.openMove?.kind === kind && view.openMove.id === id;
  function grip(kind: 'area' | 'group', item: OrganizerItem) {
    return (
      <button
        className="portal-icon-button organizer-grip"
        type="button"
        data-organizer-move={kind}
        data-organizer-id={item.id}
        aria-label={`Move ${item.name || 'new group'}`}
        aria-expanded={expanded(kind, item.id)}
        data-reorder-handle=""
        data-reorder-button=""
        data-reorder-mouse-immediate=""
        onClick={() => run(kind === 'area' ? 'toggle-area' : 'toggle-group', item.id)}
      >
        <span aria-hidden="true">⠿</span>
      </button>
    );
  }
  function controls(index: number, count: number, label: string, extra?: React.ReactNode) {
    return (
      <div className="organizer-move-controls" role="group" aria-label={`Move ${label}`}>
        <button
          type="button"
          className="text-button"
          data-organizer-step="-1"
          disabled={index === 0}
          onClick={() => run('up')}
        >
          Move up
        </button>
        <button
          type="button"
          className="text-button"
          data-organizer-step="1"
          disabled={index === count - 1}
          onClick={() => run('down')}
        >
          Move down
        </button>
        {extra}
      </div>
    );
  }
  return (
    <>
      <div className="area-organizer">
        <p className="organizer-instructions">Drag a grip, or select it for move controls.</p>
        <div className="area-organizer-list" data-reorder-group="">
          {view.sections.map((section, index) => {
            const areas = (
              <ul className="organizer-areas" data-reorder-group="">
                {section.areas.map((area, i) => (
                  <li
                    key={area.id}
                    className="organizer-area"
                    data-organizer-area=""
                    data-reorder-item={area.id}
                    data-reorder-handle-only=""
                  >
                    <div className="organizer-heading">
                      {grip('area', area)}
                      <span className="nav-icon" aria-hidden="true">
                        {area.icon}
                      </span>
                      <span>{area.name}</span>
                    </div>
                    {expanded('area', area.id)
                      ? controls(
                          i,
                          section.areas.length,
                          area.name,
                          <label className="organizer-destination">
                            Move to
                            <select
                              data-organizer-destination=""
                              aria-label={`Move ${area.name} to group`}
                              value={section.id}
                              onChange={(event) =>
                                run('destination', area.id, event.currentTarget.value)
                              }
                            >
                              <option value="">No group</option>
                              {groups.map((group) => (
                                <option key={group.id} value={group.id}>
                                  {group.name.trim() || 'New group'}
                                </option>
                              ))}
                            </select>
                          </label>,
                        )
                      : null}
                  </li>
                ))}
              </ul>
            );
            if (!section.id)
              return (
                <div
                  key=""
                  className="organizer-loose"
                  data-organizer-section=""
                  data-reorder-item=""
                >
                  {areas}
                </div>
              );
            return (
              <section
                key={section.id}
                className="organizer-group"
                data-organizer-section={section.id}
                data-reorder-item={section.id}
                data-reorder-handle-only=""
              >
                <div className="organizer-heading organizer-group-heading">
                  <label className="organizer-group-name" title="Rename group">
                    <input
                      data-organizer-name=""
                      aria-label="Group name"
                      placeholder="Group name"
                      maxLength={60}
                      value={section.name}
                      onChange={(event) => run('rename', section.id, event.currentTarget.value)}
                    />
                    <span className="organizer-rename-icon" aria-hidden="true">
                      ✎
                    </span>
                  </label>
                  {grip('group', section)}
                </div>
                {expanded('group', section.id)
                  ? controls(
                      index,
                      groups.length,
                      section.name || 'new group',
                      <button
                        type="button"
                        className="text-button"
                        data-organizer-remove=""
                        onClick={() => run('remove')}
                      >
                        Remove group
                      </button>,
                    )
                  : null}
                {areas}
                {!section.areas.length ? (
                  <p className="organizer-empty">Drop an Area here</p>
                ) : null}
              </section>
            );
          })}
        </div>
        <p className="organizer-no-group-drop" data-reorder-item="">
          Drop here to remove from group
        </p>
        <p className="area-organizer-error" role="status" hidden={!view.error}>
          {view.error}
        </p>
      </div>
      {createPortal(
        <button
          type="button"
          className="text-button organizer-add-group"
          data-organizer-add=""
          data-react-organizer-add=""
          onClick={() => run('add')}
        >
          + Add group
        </button>,
        document.querySelector('#edit-heading-action')!,
      )}
    </>
  );
}
