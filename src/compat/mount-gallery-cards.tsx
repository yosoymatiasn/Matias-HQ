import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge, LegacyRenderer } from '../state/contracts';
import type { GalleryCardTarget } from '../state/gallery-card';
import { GalleryCard } from '../features/gallery/GalleryCard';

function bookmark(host: HTMLElement) {
  const active = document.activeElement;
  const control = active instanceof HTMLElement && host.contains(active) ? active : undefined;
  return {
    selector: control?.dataset.edit
      ? `[data-edit="${CSS.escape(control.dataset.edit)}"]${control.dataset.id ? `[data-id="${CSS.escape(control.dataset.id)}"]` : ''}`
      : control?.matches('.profile-shot-link')
        ? `[data-reorder-item="${CSS.escape(control.closest<HTMLElement>('[data-reorder-item]')!.dataset.reorderItem!)}"] .profile-shot-link`
        : undefined,
    scroll: host.querySelector('.profile-gallery')?.scrollLeft ?? 0,
  };
}
function restore(host: HTMLElement, saved: ReturnType<typeof bookmark>) {
  const gallery = host.querySelector('.profile-gallery');
  if (gallery) gallery.scrollLeft = saved.scroll;
  if (saved.selector)
    host.querySelector<HTMLElement>(saved.selector)?.focus({ preventScroll: true });
}
export function galleryCardsRenderer(bridge: HqBridge): LegacyRenderer {
  const roots = new Map<HTMLElement, { root: Root; target: GalleryCardTarget }>();
  return {
    mount() {
      document.querySelectorAll<HTMLElement>('[data-gallery-body]').forEach((host) => {
        if (roots.has(host) || host.closest('[data-react-card-board]')) return;
        const target = bridge.getGalleryCardTarget(host);
        const saved = bookmark(host);
        const root = createRoot(host);
        roots.set(host, { root, target });
        host.dataset.reactOwned = '';
        host.dataset.reactGalleryBody = '';
        flushSync(() => root.render(<GalleryCard bridge={bridge} target={target} />));
        restore(host, saved);
      });
    },
    unmount() {
      roots.forEach(({ root, target }, host) => {
        const saved = bookmark(host);
        root.unmount();
        delete host.dataset.reactOwned;
        delete host.dataset.reactGalleryBody;
        bridge.restoreGalleryCard(host, target);
        restore(host, saved);
      });
      roots.clear();
    },
  };
}
