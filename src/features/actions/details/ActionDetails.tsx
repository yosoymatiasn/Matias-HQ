import { useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type {
  ActionDetailsHosts,
  ActionDetailsSession,
  ActionDetailsResult,
} from '../../../state/action-details';
import { Disclosure } from '../../../components/editor/Disclosure';
import { ScheduleFields } from './ScheduleFields';
import { LinkFields } from './LinkFields';
import { readActionDetailsDraft } from './read-draft';

export function ActionDetails({
  hosts,
  session,
  registerSubmit,
}: {
  hosts: ActionDetailsHosts;
  session: ActionDetailsSession;
  registerSubmit: (submit: () => boolean) => void;
}) {
  const { opening } = session,
    initial = opening.initial;
  const [result, setResult] = useState<ActionDetailsResult>({ ok: true });
  useLayoutEffect(() => {
    registerSubmit(() => {
      const next = session.commit(readActionDetailsDraft(hosts.fields.closest('form')!));
      setResult(next);
      return next.ok;
    });
    return () => registerSubmit(() => false);
  }, [hosts, session, registerSubmit]);
  useLayoutEffect(() => {
    if (result.ok) return;
    const { field } = result;
    const target =
      field === 'schedule'
        ? hosts.fields.querySelector('[data-action-schedule-error]')
        : field === 'music'
          ? hosts.fields.querySelector('[name="taskMusic"]')
          : field === 'links'
            ? hosts.fields.querySelectorAll('[data-task-link]')[result.linkIndex ?? 0]
            : undefined;
    const disclosure = target?.closest('details');
    if (disclosure) disclosure.open = true;
    if (field === 'music') (target as HTMLInputElement)?.focus();
    if (field === 'links') {
      const name = target?.querySelector<HTMLInputElement>('[data-task-link-name]');
      (name?.value.trim()
        ? target?.querySelector<HTMLInputElement>('[data-task-link-url]')
        : name
      )?.focus();
    }
  }, [result, hosts]);
  const unavailable =
    initial.readingRotation &&
    !opening.rotations.some((group) =>
      group.rotations.some((r) => r.value === initial.readingRotation),
    );
  return (
    <>
      <label>
        {opening.noun}
        <input name="taskText" defaultValue={initial.text} required maxLength={250} />
      </label>
      <label className="task-notes-field">
        Notes
        <textarea name="taskNotes" rows={3} maxLength={5000} defaultValue={initial.notes} />
      </label>
      <ScheduleFields opening={opening} error={!result.ok && result.field === 'schedule'} />
      <Disclosure label={opening.musicSummary}>
        <label>
          Spotify song or album
          <input
            type="text"
            inputMode="url"
            name="taskMusic"
            maxLength={400}
            defaultValue={initial.music}
            placeholder="Paste a Spotify link"
          />
        </label>
        {initial.albumFinished !== undefined && (
          <label className="task-album-finished">
            <input type="checkbox" name="albumFinished" defaultChecked={initial.albumFinished} />{' '}
            Album finished
          </label>
        )}
      </Disclosure>
      <Disclosure label="Additional actions">
        <LinkFields initial={initial.links} error={!result.ok && result.field === 'links'} />
        {initial.readingRotation !== undefined && (
          <label>
            Reading rotation
            <select name="readingRotation" defaultValue={initial.readingRotation}>
              <option value="">None</option>
              {unavailable && (
                <option value={initial.readingRotation}>Unavailable collection</option>
              )}
              {opening.rotations.map((group, index) => (
                <optgroup key={index} label={group.name}>
                  {group.rotations.map((rotation) => (
                    <option key={rotation.value} value={rotation.value}>
                      {rotation.title}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        )}
        {opening.destinations.length > 0 && (
          <label>
            Move to
            <select name="taskDestination" defaultValue="">
              <option value="">Keep in this card</option>
              {opening.destinations.map((destination) => (
                <option key={destination.value} value={destination.value}>
                  {destination.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </Disclosure>
      {createPortal(
        <button
          type="button"
          className="text-button item-remove-action"
          data-delete-edited-task
          onClick={(event) => session.remove(event.detail === 0)}
        >
          Delete {opening.noun.toLowerCase()}
        </button>,
        hosts.secondary,
      )}
    </>
  );
}
