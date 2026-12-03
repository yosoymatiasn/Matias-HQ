import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { FavoritePlacement } from '../features/music/FavoritePlacement';
export function mountFavoritePlacement(bridge: HqBridge) {
  let root: Root | undefined, host: HTMLElement | undefined;
  return bridge.attachFavoritePlacementRenderer({
    mount(fields, session) {
      host = fields;
      host.dataset.reactFavoritePlacement = '';
      root = createRoot(host);
      let submit = () => false;
      flushSync(() =>
        root!.render(
          <FavoritePlacement
            session={session}
            registerSubmit={(callback) => {
              submit = callback;
            }}
          />,
        ),
      );
      return () => submit();
    },
    unmount() {
      root?.unmount();
      root = undefined;
      if (host) delete host.dataset.reactFavoritePlacement;
      host = undefined;
    },
  });
}
