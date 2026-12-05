import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
export function mountMediaLibrary(bridge: HqBridge) {
  let root: Root | undefined, host: HTMLElement | undefined;
  let loaded: typeof import('../features/media/MediaLibrary').MediaLibrary | undefined;
  return bridge.attachMediaLibraryRenderer({
    mount(fields, session, focusUpload) {
      host = fields;
      host.dataset.reactMediaLibrary = '';
      const current = (root = createRoot(host));
      function show(MediaLibrary: NonNullable<typeof loaded>) {
        if (root !== current) return;
        flushSync(() => current.render(<MediaLibrary session={session} />));
        if (focusUpload) fields.querySelector('input')?.focus();
      }
      if (loaded) {
        show(loaded);
        return;
      }
      flushSync(() => current.render(<p role="status">Loading Media Library…</p>));
      void import('../features/media/MediaLibrary').then(
        ({ MediaLibrary }) => {
          loaded = MediaLibrary;
          show(MediaLibrary);
        },
        () => {
          if (root === current)
            current.render(
              <p role="alert">Could not load Media Library. Reload HQ to try again.</p>,
            );
        },
      );
    },
    unmount() {
      root?.unmount();
      root = undefined;
      if (host) delete host.dataset.reactMediaLibrary;
      host = undefined;
    },
  });
}
