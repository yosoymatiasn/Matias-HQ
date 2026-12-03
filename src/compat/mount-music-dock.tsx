import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { MusicDock } from '../features/music/MusicDock';
export function mountMusicDock(bridge: HqBridge) {
  let root: Root | undefined,
    host: HTMLElement | undefined,
    original: ChildNode[] = [];
  return bridge.attachMusicDockRenderer({
    render(next, view) {
      if (!root) {
        host = next;
        original = Array.from(host.childNodes);
        host.dataset.reactMusicDock = '';
        host.replaceChildren();
        root = createRoot(host);
      }
      flushSync(() => root!.render(<MusicDock bridge={bridge} view={view} />));
    },
    unmount() {
      const active = host?.contains(document.activeElement)
        ? (document.activeElement as HTMLElement)
        : undefined;
      const selector = active?.dataset.musicAction
        ? `[data-music-action="${CSS.escape(active.dataset.musicAction)}"]`
        : active?.matches('[data-music-seek]')
          ? '[data-music-seek]'
          : active?.matches('[data-music-autoplay]')
            ? '[data-music-autoplay]'
            : undefined;
      root?.unmount();
      root = undefined;
      if (host) {
        delete host.dataset.reactMusicDock;
        host.replaceChildren(...original);
        const restoredHost = host;
        if (selector)
          queueMicrotask(() =>
            restoredHost.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true }),
          );
      }
      host = undefined;
      original = [];
    },
  });
}
