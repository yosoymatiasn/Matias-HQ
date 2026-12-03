import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { MusicSettings } from '../features/music/MusicSettings';
export function mountMusicSettings(bridge: HqBridge) {
  let root: Root | undefined,
    host: HTMLDialogElement | undefined,
    original: ChildNode[] = [];
  return bridge.attachMusicSettingsRenderer({
    mount(next, session) {
      host = next;
      original = Array.from(host.childNodes);
      host.replaceChildren();
      host.dataset.reactMusicSettings = '';
      root = createRoot(host);
      flushSync(() => root!.render(<MusicSettings session={session} />));
    },
    unmount() {
      root?.unmount();
      root = undefined;
      if (host) {
        delete host.dataset.reactMusicSettings;
        host.replaceChildren(...original);
      }
      host = undefined;
      original = [];
    },
  });
}
