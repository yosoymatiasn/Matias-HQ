import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { AreaEditor } from '../features/areas/AreaEditor';

export function mountAreaEditor(bridge: HqBridge) {
  let root: Root | undefined, host: HTMLElement | undefined;
  return bridge.attachAreaEditorRenderer({
    mount(hosts, session) {
      host = hosts.fields;
      host.dataset.reactAreaEditor = '';
      root = createRoot(host);
      let submit = () => false;
      flushSync(() =>
        root!.render(
          <AreaEditor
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
      if (host) delete host.dataset.reactAreaEditor;
      host = undefined;
    },
  });
}
