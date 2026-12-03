import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import { Sidebar } from '../features/sidebar/Sidebar';
import type { HqBridge } from '../state/contracts';

/** Own sidebar contents, preserving the existing drawer host and its event lifecycle. */
export function mountSidebar(bridge: HqBridge) {
  const host = document.querySelector<HTMLElement>('#sidebar')!;
  const original = [...host.childNodes];
  const backupsOpen = Boolean(host.querySelector<HTMLDetailsElement>('#sidebar-backups')?.open);
  const bookmark = () => {
    const element = document.activeElement as HTMLElement | null;
    if (!host.contains(element)) return {};
    return {
      id: element?.id,
      href: element?.closest('a')?.getAttribute('href'),
      group: element?.dataset.toggleAreaGroup,
      backups: element?.matches('#sidebar-backups summary'),
    };
  };
  const restoreFocus = (focus: ReturnType<typeof bookmark>) => {
    const target = focus.id
      ? document.getElementById(focus.id)
      : focus.href
        ? [...host.querySelectorAll('a')].find((a) => a.getAttribute('href') === focus.href)
        : focus.group
          ? [...host.querySelectorAll<HTMLElement>('[data-toggle-area-group]')].find(
              (button) => button.dataset.toggleAreaGroup === focus.group,
            )
          : focus.backups
            ? host.querySelector<HTMLElement>('#sidebar-backups summary')
            : undefined;
    target?.focus({ preventScroll: true });
  };
  const focused = bookmark();
  host.dataset.reactSidebar = '';
  host.dataset.reactOwned = '';
  const root = createRoot(host);
  const detach = bridge.attachSidebarRenderer(() =>
    flushSync(() => root.render(<Sidebar bridge={bridge} backupsOpen={backupsOpen} />)),
  );
  restoreFocus(focused);
  return () => {
    const focused = bookmark();
    const open = Boolean(host.querySelector<HTMLDetailsElement>('#sidebar-backups')?.open);
    detach();
    root.unmount();
    delete host.dataset.reactSidebar;
    delete host.dataset.reactOwned;
    host.replaceChildren(...original);
    const backups = host.querySelector<HTMLDetailsElement>('#sidebar-backups');
    if (backups) backups.open = open;
    bridge.restoreLegacySidebar();
    restoreFocus(focused);
  };
}
