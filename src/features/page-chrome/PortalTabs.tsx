import { routeHref } from '../../app/navigation';
import type { PageChromeServices } from './services';
import { usePageMenu } from '../../components/use-page-menu';
import { usePageRefreshState } from '../../state/page-refresh';
import { useLayoutEffect, useRef } from 'react';

import type { PortalTabsSnapshot } from '../../state/page-chrome';
export function PortalTabs({
  bridge,
  data,
}: {
  bridge: PageChromeServices;
  data: PortalTabsSnapshot;
}) {
  const [editing, setEditing] = usePageRefreshState(false);
  const [title, setTitle] = usePageRefreshState(data.activeTitle);
  const input = useRef<HTMLInputElement>(null);
  const { ref: menu, close, disclosure } = usePageMenu(true);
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
              href={routeHref(link.href)}
              draggable={false}
              aria-current={link.current ? 'page' : undefined}
              data-reorder-item={link.reorderId}
              aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight"
            >
              {link.title}
            </a>
          ))}
        </nav>
        {(!data.people || data.canRemove) && (
          <div className="portal-tab-actions">
            {!data.people && (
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
            )}
            {data.canRemove && (
              <details className="portal-tab-menu" ref={menu} {...disclosure}>
                <summary
                  className="portal-icon-button"
                  aria-label={`Options for ${data.activeTitle}`}
                  title="Tab options"
                >
                  ⋯
                </summary>
                <div>
                  {data.canRename && (
                    <button
                      type="button"
                      className="text-button"
                      data-edit="rename-tab"
                      onClick={() => {
                        if (menu.current) close();
                        setTitle(data.activeTitle);
                        input.current?.setCustomValidity('');
                        setEditing(true);
                      }}
                    >
                      Rename tab
                    </button>
                  )}
                  <button
                    type="button"
                    className="text-button nyc-delete"
                    data-edit="remove-tab"
                    onClick={() => {
                      if (menu.current) close();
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
