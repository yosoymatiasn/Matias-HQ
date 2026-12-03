import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { NycCategoryHosts, NycCategorySession } from '../../state/nyc-category';
import { Disclosure } from '../../components/editor/Disclosure';
export function NycCategoryEditor({
  hosts,
  session,
  registerSubmit,
}: {
  hosts: NycCategoryHosts;
  session: NycCategorySession;
  registerSubmit(callback: () => boolean): void;
}) {
  const { opening } = session,
    { initial } = opening;
  const name = useRef<HTMLInputElement>(null),
    layout = useRef<HTMLSelectElement>(null);
  const icon = useRef<HTMLInputElement>(null),
    media = useRef<HTMLSelectElement>(null);
  useLayoutEffect(() => {
    const input = name.current!;
    const reset = () => {
      if (opening.editing && !input.value.trim()) input.value = session.resetName();
    };
    input.addEventListener('change', reset);
    registerSubmit(() =>
      session.commit({
        name: input.value,
        layout: layout.current!.value,
        icon: icon.current!.value,
        mediaId: media.current?.value ?? '',
      }),
    );
    return () => {
      input.removeEventListener('change', reset);
      registerSubmit(() => false);
    };
  }, [session, opening.editing, registerSubmit]);
  const visual = () => session.changeVisual(icon.current!.value, media.current?.value ?? '');
  return (
    <>
      <label>
        Name
        <input
          ref={name}
          name="name"
          maxLength={80}
          required
          defaultValue={initial.name}
          onInput={(e) => {
            if (!(e.nativeEvent as InputEvent).isComposing)
              session.changeName(e.currentTarget.value);
          }}
        />
      </label>
      <label>
        Link layout
        <select
          ref={layout}
          name="linkLayout"
          defaultValue={initial.layout}
          onChange={(e) => session.changeLayout(e.currentTarget.value)}
        >
          <option value="list">Compact list</option>
          <option value="grid">Visual grid</option>
        </select>
      </label>
      <Disclosure label="Appearance" summary={opening.customVisual ? 'Custom' : undefined}>
        <label>
          Icon{' '}
          <input
            ref={icon}
            name="linkIcon"
            maxLength={12}
            placeholder="Emoji or initials"
            defaultValue={initial.icon}
            onInput={(e) => {
              if (!(e.nativeEvent as InputEvent).isComposing) visual();
            }}
          />
        </label>
        {opening.media.length > 0 && (
          <label>
            Image from Media Library
            <select ref={media} name="linkMedia" defaultValue={initial.mediaId} onChange={visual}>
              <option value="">None</option>
              {opening.media.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </Disclosure>
      {opening.editing &&
        createPortal(
          <button
            type="button"
            className="card-settings-remove"
            data-delete-nyc-category
            onClick={() => void session.remove()}
          >
            Remove category
          </button>,
          hosts.secondary,
        )}
    </>
  );
}
