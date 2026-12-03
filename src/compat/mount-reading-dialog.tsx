import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { ReadingPool } from '../features/reading/ReadingPool';
import { ReadingDocument } from '../features/reading/ReadingDocument';
import { ReadingEditor } from '../features/reading/ReadingEditor';
export function mountReadingDialog(bridge: HqBridge) {
  let root: Root | undefined, host: HTMLElement | undefined;
  return bridge.attachReadingDialogRenderer({
    mount(hosts, session) {
      host = hosts.fields;
      host.dataset.reactReadingDialog = session.opening.kind;
      root = createRoot(host);
      let submit = () => false;
      const opening = session.opening;
      flushSync(() =>
        root!.render(
          opening.kind === 'pool' ? (
            <ReadingPool opening={opening} session={session} />
          ) : opening.kind === 'document' ? (
            <ReadingDocument opening={opening} session={session} hosts={hosts} />
          ) : (
            <ReadingEditor
              opening={opening}
              session={session}
              hosts={hosts}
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
      if (host) delete host.dataset.reactReadingDialog;
      host = undefined;
    },
  });
}
