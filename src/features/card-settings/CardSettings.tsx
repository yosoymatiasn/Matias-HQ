import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import type { CardSettingsSession, SettingsHosts } from '../../state/card-settings';
import { RoutineSettings } from './RoutineSettings';
import { GallerySettings } from './GallerySettings';
import { UpcomingSettings } from './UpcomingSettings';
import type { CardSetting } from '../../state/card-settings';
import { ChoiceField } from './ChoiceField';

/** Draft controls survive board rerenders; commands retain the existing save/undo rules. */
export function CardSettings({
  session,
  hosts,
}: {
  session: CardSettingsSession;
  hosts: SettingsHosts;
}) {
  const initial = session.initial;
  const [gallery, setGallery] = useState(initial.gallery);
  const changeDisplay = (name: CardSetting, value: string) => {
    session.change(name, value);
    if (initial.gallery) setGallery(session.getGallery());
  };
  const [compact, setCompact] = useState(initial.compact);
  const [pinned, setPinned] = useState(initial.pinned);
  const [destination, setDestination] = useState('');
  const title = useRef<HTMLInputElement>(null);
  // React onChange fires on every keystroke; the existing title field commits on native change.
  useLayoutEffect(() => {
    const input = title.current;
    const commit = () => session.change('compactCardTitle', input?.value ?? '');
    input?.addEventListener('change', commit);
    return () => input?.removeEventListener('change', commit);
  }, [session]);
  const icon = useRef<HTMLInputElement>(null);
  const media = useRef<HTMLSelectElement>(null);
  const widthNote = useSyncExternalStore(session.subscribeWidth, session.getWidthNote);
  const saveVisual = () =>
    session.changeVisual(icon.current?.value ?? '', media.current?.value ?? '');
  return (
    <>
      <div className="card-editor-fields card-settings-fields">
        {(initial.compactAvailable || initial.widthOptions.length > 0) && (
          <div className="card-settings-group">
            <section className="card-display-settings" aria-labelledby="card-display-title">
              <h3 id="card-display-title">Display</h3>
              <div className="card-display-choices">
                {initial.compactAvailable && (
                  <ChoiceField
                    name="cardView"
                    label="View"
                    options={[
                      { value: '', label: 'Standard' },
                      { value: 'compact', label: 'Compact' },
                    ]}
                    value={initial.compact ? 'compact' : ''}
                    onChange={(value) => {
                      setCompact(value === 'compact');
                      changeDisplay('cardView', value);
                    }}
                  />
                )}
                {initial.kind === 'links' && (
                  <ChoiceField
                    name="linkLayout"
                    label="Link layout"
                    options={[
                      { value: 'list', label: 'List' },
                      { value: 'grid', label: 'Tiles' },
                    ]}
                    value={initial.layout}
                    onChange={(value) => session.change('linkLayout', value)}
                  />
                )}
                {initial.widthOptions.length > 0 && (
                  <ChoiceField
                    name="cardWidth"
                    label="Width"
                    width
                    note={widthNote}
                    options={initial.widthOptions}
                    value={initial.width}
                    onChange={(value) => session.change('cardWidth', value)}
                  />
                )}
              </div>
              {gallery && <GallerySettings gallery={gallery} change={changeDisplay} />}
            </section>
            {initial.compactMenu && (
              <div data-compact-card-actions hidden={!compact}>
                {(initial.addLink || initial.addPhotoLabel) && (
                  <button
                    type="button"
                    className="card-settings-action"
                    data-add-compact-item
                    aria-haspopup="dialog"
                    onClick={() => (initial.addPhotoLabel ? session.addPhoto() : session.addLink())}
                  >
                    <span>Add {initial.addPhotoLabel || 'link'}</span>
                    <span aria-hidden="true">›</span>
                  </button>
                )}
                <label>
                  Title
                  <input
                    ref={title}
                    name="compactCardTitle"
                    maxLength={250}
                    defaultValue={initial.title}
                  />
                </label>
              </div>
            )}
          </div>
        )}
        {(initial.routine || initial.upcoming) && (
          <div className="card-settings-group">
            {initial.routine && <RoutineSettings session={session} />}
            {initial.upcoming && <UpcomingSettings session={session} />}
          </div>
        )}
        {initial.kind === 'tasks' && (
          <div className="card-settings-group">
            <label className="card-history-setting">
              <input
                type="checkbox"
                name="showCompletionsInHistory"
                defaultChecked={initial.showCompletionsInHistory}
                onChange={(event) =>
                  session.change('showCompletionsInHistory', String(event.currentTarget.checked))
                }
              />
              Show new completions in History
            </label>
          </div>
        )}
        {initial.checkInActive !== null && (
          <div className="card-settings-group">
            <label className="card-history-setting">
              <input
                type="checkbox"
                name="checkInActive"
                defaultChecked={initial.checkInActive}
                onChange={(event) =>
                  session.change('checkInActive', String(event.currentTarget.checked))
                }
              />
              Check-in active
            </label>
          </div>
        )}
        {initial.kind === 'reading' && (
          <div className="card-settings-group">
            <button
              className="card-settings-action"
              type="button"
              data-manage-readings
              onClick={() => session.manageReadings()}
            >
              <span>{initial.readingLabel}</span>
              <span aria-hidden="true">›</span>
            </button>
          </div>
        )}
        <div className="card-settings-group">
          <fieldset className="card-colors">
            <legend>Card color</legend>
            {initial.colors.map(({ value, label }) => (
              <label className="card-color" key={value}>
                <input
                  className="visually-hidden"
                  type="radio"
                  name="cardTint"
                  value={value}
                  defaultChecked={value === initial.tint}
                  onChange={() => session.change('cardTint', value)}
                />
                <span className="card-color-swatch" data-card-tint={value} aria-hidden="true" />
                <span className="card-color-name">{label}</span>
              </label>
            ))}
          </fieldset>
          {initial.kind === 'links' && (
            <details className="editor-disclosure">
              <summary>
                Card icon
                {initial.customVisual && <span className="editor-disclosure-value">Custom</span>}
              </summary>
              <div className="editor-disclosure-body">
                <label>
                  Icon{' '}
                  <input
                    ref={icon}
                    name="linkIcon"
                    maxLength={12}
                    placeholder="Emoji or initials"
                    defaultValue={initial.icon}
                    onInput={(event) => {
                      if (!(event.nativeEvent as InputEvent).isComposing) saveVisual();
                    }}
                  />
                </label>
                {initial.media.length > 0 && (
                  <label>
                    Image from Media Library
                    <select
                      ref={media}
                      name="linkMedia"
                      defaultValue={initial.mediaId}
                      onChange={saveVisual}
                    >
                      <option value="">None</option>
                      {initial.media.map(({ value, label }) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            </details>
          )}
        </div>
        {(initial.tabs.length > 0 || initial.destinations.length > 0) && (
          <div className="card-settings-group">
            {initial.tabs.length > 0 && (
              <label>
                Tab
                <select
                  name="cardTab"
                  defaultValue={initial.tab}
                  onChange={(event) => session.change('cardTab', event.currentTarget.value)}
                >
                  {initial.tabs.map(({ value, label }) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {initial.destinations.length > 0 && (
              <div className="card-move">
                <label>
                  Move to
                  <select
                    name="cardDestination"
                    value={destination}
                    onChange={(event) => setDestination(event.currentTarget.value)}
                  >
                    <option value="">Choose an area…</option>
                    {initial.destinations.map(({ value, label }) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="text-button"
                  data-move-card
                  disabled={!destination}
                  onClick={() => session.move(destination)}
                >
                  Move card
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      {createPortal(
        initial.canPin && (
          <button
            type="button"
            className="card-settings-pin"
            data-card-dashboard-pin
            aria-label="Pin to Dashboard"
            aria-pressed={pinned}
            onClick={() => {
              setPinned(!pinned);
              session.setPinned(!pinned);
            }}
          >
            <span className="pin-icon" aria-hidden="true" />
            <span className="card-pin-hint" aria-hidden="true">
              {pinned ? 'Unpin from Dashboard' : 'Pin to Dashboard'}
            </span>
          </button>
        ),
        hosts.heading,
      )}
      {createPortal(
        initial.canRemove && (
          <button
            type="button"
            className="card-settings-remove"
            data-delete-card
            onClick={() => {
              void session.remove();
            }}
          >
            Remove card
          </button>
        ),
        hosts.secondary,
      )}
    </>
  );
}
