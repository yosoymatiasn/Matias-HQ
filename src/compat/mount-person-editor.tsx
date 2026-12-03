import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { PersonEditor } from '../features/people/PersonEditor';

export function mountPersonEditor(bridge: HqBridge) {
  let root: Root | undefined, host: HTMLElement | undefined;
  return bridge.attachPersonEditorRenderer({
    mount(hosts, session) {
      host = hosts.fields;
      host.dataset.reactPersonEditor = '';
      root = createRoot(host);
      let submit = () => false;
      flushSync(() =>
        root!.render(
          <PersonEditor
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
      if (host) delete host.dataset.reactPersonEditor;
      host = undefined;
    },
  });
}
