import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { NycEditor } from '../features/nyc/NycEditor';

export function mountNycEditor(bridge: HqBridge) {
  let root: Root | undefined, host: HTMLElement | undefined;
  return bridge.attachNycEditorRenderer({
    mount(hosts, session) {
      host = hosts.fields;
      host.dataset.reactNycEditor = '';
      root = createRoot(host);
      let submit = () => false;
      flushSync(() =>
        root!.render(
          <NycEditor
            hosts={hosts}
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
      if (host) delete host.dataset.reactNycEditor;
      host = undefined;
    },
  });
}
