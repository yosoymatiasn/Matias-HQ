import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { GalleryPhotoEditor } from '../features/gallery/GalleryPhotoEditor';
import { GalleryPhotoViewer } from '../features/gallery/GalleryPhotoViewer';
export function mountGalleryDialog(bridge: HqBridge) {
  let root: Root | undefined, host: HTMLElement | undefined;
  return bridge.attachGalleryDialogRenderer({
    mount(hosts, session) {
      host = hosts.fields;
      host.dataset.reactGalleryDialog = session.opening.kind;
      root = createRoot(host);
      let submit = () => false;
      const opening = session.opening;
      flushSync(() =>
        root!.render(
          opening.kind === 'view' ? (
            <GalleryPhotoViewer opening={opening} />
          ) : (
            <GalleryPhotoEditor
              opening={opening}
              hosts={hosts}
              session={session}
              registerSubmit={(callback) => {
                submit = callback;
              }}
            />
          ),
        ),
      );
      return () => submit();
    },
    unmount() {
      root?.unmount();
      root = undefined;
      if (host) delete host.dataset.reactGalleryDialog;
      host = undefined;
    },
  });
}
