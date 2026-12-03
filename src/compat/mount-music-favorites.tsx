import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge, LegacyRenderer } from '../state/contracts';
import type { MusicFavoritesTarget } from '../state/music-favorites';
import { MusicFavorites } from '../features/music/MusicFavorites';
function bookmark(host: HTMLElement) {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !host.contains(active)) return;
  for (const key of ['data-play-music', 'data-remove-music-favorite']) {
    const id = active.getAttribute(key);
    if (id) return `[${key}="${CSS.escape(id)}"]`;
  }
}
export function musicFavoritesRenderer(bridge: HqBridge): LegacyRenderer {
  const roots = new Map<HTMLElement, { root: Root; target: MusicFavoritesTarget }>();
  return {
    mount() {
      document.querySelectorAll<HTMLElement>('[data-music-favorites-body]').forEach((host) => {
        if (roots.has(host) || host.closest('[data-react-card-board]')) return;
        const target = bridge.getMusicFavoritesTarget(host),
          saved = bookmark(host),
          root = createRoot(host);
        roots.set(host, { root, target });
        host.dataset.reactOwned = '';
        host.dataset.reactMusicFavorites = '';
        flushSync(() => root.render(<MusicFavorites bridge={bridge} target={target} />));
        if (saved) host.querySelector<HTMLElement>(saved)?.focus({ preventScroll: true });
      });
    },
    unmount() {
      roots.forEach(({ root, target }, host) => {
        const saved = bookmark(host);
        root.unmount();
        delete host.dataset.reactOwned;
        delete host.dataset.reactMusicFavorites;
        bridge.restoreMusicFavorites(host, target);
        if (saved) host.querySelector<HTMLElement>(saved)?.focus({ preventScroll: true });
      });
      roots.clear();
    },
  };
}
