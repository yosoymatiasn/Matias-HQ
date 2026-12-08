import { useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { NycEditorHosts, NycEditorSession } from '../../state/nyc-editor';
import { readSiteIconChoice, siteIconChoice, siteIconChoices } from '../../domain/links';
import { Disclosure } from '../../components/editor/Disclosure';
import { NycScheduleFields } from './NycScheduleFields';
import { readRecurrenceDraft } from '../../components/schedule/read-recurrence';
export function NycEditor({
  hosts,
  session,
  registerSubmit,
}: {
  hosts: NycEditorHosts;
  session: NycEditorSession;
  registerSubmit(callback: () => boolean): void;
}) {
  const { opening } = session,
    { initial } = opening;
  const [error, setError] = useState('');
  useLayoutEffect(() => {
    registerSubmit(() => {
      const scope = hosts.fields;
      const value = (name: string) =>
        scope.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
          `[name="${name}"]`,
        )?.value ?? '';
      const result = session.commit({
        url: value('url'),
        name: value('title'),
        section: value('section'),
        note: value('note'),
        neighborhood: value('neighborhood'),
        tags: value('tags'),
        flags: opening.flags
          .filter((f) => scope.querySelector<HTMLInputElement>(`[name="${f.value}"]`)?.checked)
          .map((f) => f.value),
        icon: value('linkIcon'),
        mediaId: value('linkMedia'),
        hideFavicon: readSiteIconChoice(value('siteIcon')),
        schedules: [...scope.querySelectorAll('.nyc-schedule-rule')].map((rule) => {
          const v = (name: string) =>
            rule.querySelector<HTMLInputElement>(`[name="schedule-${name}"]`)!.value;
          const recurrence = readRecurrenceDraft(rule);
          return {
            ...recurrence,
            date: recurrence.repeat === 'once' ? v('date') : undefined,
            label: v('label'),
            time: v('time'),
            endTime: v('end-time'),
            timeZone: v('time-zone'),
            url: v('url'),
          };
        }),
      });
      if (result.ok || result.field === 'schedule') setError(result.ok ? '' : (result.error ?? ''));
      if (!result.ok && result.field === 'schedule') {
        const disclosure = scope.querySelector('[data-schedule-rules]')?.closest('details');
        if (disclosure) disclosure.open = true;
      }
      if (!result.ok && result.field === 'url') {
        const input = scope.querySelector<HTMLInputElement>('[name=url]')!;
        input.setCustomValidity(result.error!);
        input.reportValidity();
      }
      return result.ok;
    });
    return () => registerSubmit(() => false);
  }, [hosts, session, opening, registerSubmit]);
  return (
    <>
      <label>
        Address
        <input
          name="url"
          inputMode="url"
          required
          autoFocus={!opening.editing}
          maxLength={2048}
          placeholder="https://…"
          defaultValue={initial.url}
          onInput={(e) => e.currentTarget.setCustomValidity('')}
        />
      </label>
      <label>
        Name
        <input
          name="title"
          maxLength={120}
          placeholder="Uses the website name if blank"
          defaultValue={initial.name}
        />
      </label>
      <label>
        Category
        <select name="section" defaultValue={initial.section}>
          {opening.categories.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <Disclosure label="Details" summary={initial.neighborhood || undefined}>
        <label className="nyc-link-note">
          Note
          <textarea name="note" maxLength={500} rows={2} defaultValue={initial.note} />
        </label>
        <label>
          Neighborhood
          <input name="neighborhood" maxLength={100} defaultValue={initial.neighborhood} />
        </label>
        <label>
          Tags
          <input
            name="tags"
            maxLength={120}
            placeholder="Film, Spanish, climbing…"
            defaultValue={initial.tags}
          />
        </label>
        <fieldset className="nyc-checkboxes">
          <legend className="visually-hidden">Filters</legend>
          {opening.flags.map((f) => (
            <label key={f.value}>
              <input
                type="checkbox"
                name={f.value}
                defaultChecked={initial.flags.includes(f.value)}
              />{' '}
              {f.label}
            </label>
          ))}
        </fieldset>
      </Disclosure>
      <NycScheduleFields initial={initial.schedules} error={error} />
      <Disclosure label="Appearance" summary={opening.customVisual ? 'Custom' : undefined}>
        <label>
          Icon{' '}
          <input
            name="linkIcon"
            maxLength={12}
            placeholder="Emoji or initials"
            defaultValue={initial.icon}
          />
        </label>
        {opening.media.length > 0 && (
          <label>
            Image from Media Library
            <select name="linkMedia" defaultValue={initial.mediaId}>
              <option value="">None</option>
              {opening.media.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Site icon
          <select name="siteIcon" defaultValue={siteIconChoice(initial.hideFavicon)}>
            {siteIconChoices.map(([value, title]) => (
              <option key={value} value={value}>
                {title}
              </option>
            ))}
          </select>
        </label>
      </Disclosure>
      {opening.editing &&
        createPortal(
          <button
            type="button"
            className="text-button item-remove-action"
            id="archive-nyc"
            onClick={(e) => session.archive(e.detail === 0)}
          >
            Move to Archive
          </button>,
          hosts.secondary,
        )}
    </>
  );
}
