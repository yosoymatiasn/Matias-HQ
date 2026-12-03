import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { FocusTaskDialog } from '../features/focus/FocusTaskDialog';
export function mountFocusDialog(bridge: HqBridge) {
  let root: Root | undefined, host: HTMLElement | undefined;
  return bridge.attachFocusDialogRenderer({
    mount(hosts, session) {
      host = hosts.fields;
      host.dataset.reactFocusDialog = '';
      root = createRoot(host);
      let submit: (submitter?: HTMLElement) => boolean = () => false;
      flushSync(() =>
        root!.render(
          <FocusTaskDialog
            hosts={hosts}
            session={session}
            registerSubmit={(callback) => {
              submit = callback;
            }}
          />,
        ),
      );
      return (submitter) => submit(submitter);
    },
    unmount() {
      root?.unmount();
      root = undefined;
      if (host) delete host.dataset.reactFocusDialog;
      host = undefined;
    },
  });
}
