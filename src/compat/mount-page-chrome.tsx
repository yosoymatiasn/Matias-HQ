import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import type { HqBridge, LegacyRenderer } from '../state/contracts';
import { TopBar } from '../features/page-chrome/TopBar';
import { PortalTabs } from '../features/page-chrome/PortalTabs';

/** These hosts follow the existing page lifecycle; the sidebar remains independent. */
export function pageChromeRenderer(bridge: HqBridge): LegacyRenderer {
  const roots = new Map<
    HTMLElement,
    { root: Root; original: ChildNode[]; dashboardDetails?: HTMLElement | null }
  >();
  return {
    mount() {
      document.querySelectorAll<HTMLElement>('[data-top-bar-title]').forEach((host) => {
        if (roots.has(host)) return;
        const data = bridge.getTopBar(host);
        const dashboardDetails = host.querySelector<HTMLElement>('.app-day-meta');
        const root = createRoot(host);
        roots.set(host, { root, original: [...host.childNodes], dashboardDetails });
        host.dataset.reactTopBar = '';
        flushSync(() =>
          root.render(<TopBar bridge={bridge} data={data} dashboardDetails={dashboardDetails} />),
        );
      });
      document.querySelectorAll<HTMLElement>('[data-portal-tabs]').forEach((host) => {
        if (roots.has(host)) return;
        const data = bridge.getPortalTabs(host.dataset.portalTabs!);
        if (!data) return;
        const root = createRoot(host);
        roots.set(host, { root, original: [...host.childNodes] });
        host.dataset.reactTabs = '';
        flushSync(() => root.render(<PortalTabs bridge={bridge} data={data} />));
      });
    },
    unmount() {
      roots.forEach(({ root, original, dashboardDetails }, host) => {
        const island = host.querySelector('[data-native-dashboard-details]');
        if (island && dashboardDetails) dashboardDetails.replaceChildren(...island.childNodes);
        root.unmount();
        host.replaceChildren(...original);
        delete host.dataset.reactTopBar;
        delete host.dataset.reactTabs;
      });
      roots.clear();
    },
  };
}
