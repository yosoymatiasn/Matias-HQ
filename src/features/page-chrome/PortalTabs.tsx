import { useLayoutEffect, useRef, useState } from 'react';
import type { HqBridge } from '../../state/contracts';
import type { PortalTabsSnapshot } from '../../state/page-chrome';
export function PortalTabs({ bridge, data }: { bridge: HqBridge; data: PortalTabsSnapshot }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(data.activeTitle);
  const input = useRef<HTMLInputElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const cancel = () => {
    setEditing(false);
    menu.current?.querySelector('summary')?.focus({ preventScroll: true });
  };
  useLayoutEffect(() => {
    if (editing) {
      input.current?.focus();
      input.current?.select();
    }
  }, [editing]);
  useLayoutEffect(() => {
    const click = (event: MouseEvent) => {
      if (menu.current?.open && !menu.current.contains(event.target as Node))
        menu.current.open = false;
    };
    const key = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !document.querySelector('dialog[open]') &&
        menu.current?.open
      ) {
        event.preventDefault();
        menu.current.open = false;
        menu.current.querySelector('summary')?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('click', click);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('click', click);
      document.removeEventListener('keydown', key);
    };
  }, []);
  return (
    <>
      <div className="portal-tab-controls">
        <nav
          className="portal-tab-list"
          aria-label={`${data.label} tabs`}
          data-reorder-group
          data-reorder-layout="grid"
          data-reorder-tabs={data.ownerId}
        >
          {data.links.map((link) => (
            <a
              key={link.id}
              href={link.href}
              draggable={false}
              aria-current={link.current ? 'page' : undefined}
              data-reorder-item={link.reorderId}
            >
              {link.title}
            </a>
          ))}
        </nav>
        {!data.people && (
          <div className="portal-tab-actions">
            <button
              type="button"
              className="portal-icon-button portal-tab-add"
              data-edit="new-tab"
              aria-label="Add tab"
              title="Add tab"
              aria-haspopup="dialog"
              onClick={() => bridge.portalTabAction('add', data)}
            >
              <span aria-hidden="true">+</span>
            </button>
            {data.canRename && (
              <details className="portal-tab-menu" ref={menu}>
                <summary
                  className="portal-icon-button"
                  aria-label={`Options for ${data.activeTitle}`}
                  title="Tab options"
                >
                  ⋯
                </summary>
                <div>
                  <button
                    type="button"
                    className="text-button"
                    data-edit="rename-tab"
                    onClick={() => {
                      if (menu.current) menu.current.open = false;
                      setTitle(data.activeTitle);
                      input.current?.setCustomValidity('');
                      setEditing(true);
                    }}
                  >
                    Rename tab
                  </button>
                  <button
                    type="button"
                    className="text-button nyc-delete"
                    data-edit="remove-tab"
                    onClick={() => {
                      if (menu.current) menu.current.open = false;
                      void bridge.portalTabAction('remove', data);
                    }}
                  >
                    Remove tab
                  </button>
                </div>
              </details>
            )}
          </div>
        )}
      </div>
      {data.canRename && (
        <form
          className="portal-tab-editor"
          id="portal-tab-editor"
          autoComplete="off"
          hidden={!editing}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              cancel();
            }
          }}
          onSubmit={(event) => {
            event.preventDefault();
            if (!title.trim()) {
              input.current?.setCustomValidity('Enter a tab name.');
              input.current?.reportValidity();
              return;
            }
            bridge.renamePortalTab(data, title);
          }}
        >
          <input
            ref={input}
            name="tabTitle"
            aria-label="Tab name"
            placeholder="Tab name"
            maxLength={250}
            required
            value={title}
            onChange={(event) => {
              input.current?.setCustomValidity('');
              setTitle(event.currentTarget.value);
            }}
          />
          <button type="submit" className="primary">
            Save
          </button>
          <button type="button" className="text-button" data-cancel-tab-edit onClick={cancel}>
            Cancel
          </button>
        </form>
      )}
    </>
  );
}
