import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { LinkEditorHosts, LinkEditorSession } from '../../state/link-editor';
import { readSiteIconChoice, siteIconChoice, siteIconChoices } from '../../domain/links';
import { Disclosure } from '../../components/editor/Disclosure';
import { IconPickerField } from '../../components/editor/IconPickerField';

export function LinkEditor({
  hosts,
  session,
  registerSubmit,
}: {
  hosts: LinkEditorHosts;
  session: LinkEditorSession;
  registerSubmit(callback: () => boolean): void;
}) {
  const { opening } = session;
  const { initial } = opening;
  const name = useRef<HTMLInputElement>(null);
  const url = useRef<HTMLInputElement>(null);
  const icon = useRef<HTMLInputElement>(null);
  const media = useRef<HTMLSelectElement>(null);
  const siteIcon = useRef<HTMLSelectElement>(null);
  useLayoutEffect(() => {
    registerSubmit(() =>
      session.commit({
        name: name.current!.value,
        url: url.current!.value,
        icon: icon.current!.value,
        mediaId: media.current?.value ?? '',
        hideFavicon: readSiteIconChoice(siteIcon.current?.value),
      }),
    );
    return () => registerSubmit(() => false);
  }, [registerSubmit, session]);
  return (
    <>
      <label>
        Name
        <input ref={name} name="name" defaultValue={initial.name} required maxLength={250} />
      </label>
      <label>
        Address
        <input ref={url} name="url" defaultValue={initial.url} required maxLength={250} />
      </label>
      <Disclosure label="Appearance" summary={opening.customVisual ? 'Custom' : undefined}>
        <IconPickerField
          label="Icon"
          name="linkIcon"
          initialValue={initial.icon}
          maxLength={12}
          placeholder="Emoji or initials"
          inputRef={icon}
        />
        {opening.media.length > 0 && (
          <label>
            Image from Media Library
            <select ref={media} name="linkMedia" defaultValue={initial.mediaId}>
              <option value="">None</option>
              {opening.media.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Site icon
          <select ref={siteIcon} name="siteIcon" defaultValue={siteIconChoice(initial.hideFavicon)}>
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
            data-delete-link
            onClick={(event) => session.remove(event.detail === 0)}
          >
            Delete link
          </button>,
          hosts.secondary,
        )}
    </>
  );
}
