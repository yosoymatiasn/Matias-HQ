import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { LinkEditor } from '../features/links/LinkEditor';

export function mountLinkEditor(bridge: HqBridge) {
  let root: Root | undefined, host: HTMLElement | undefined;
  return bridge.attachLinkEditorRenderer({
    mount(hosts, session) {
      host = hosts.fields;
      host.dataset.reactLinkEditor = '';
      root = createRoot(host);
      let submit = () => false;
      flushSync(() =>
        root!.render(
          <LinkEditor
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
      if (host) delete host.dataset.reactLinkEditor;
      host = undefined;
    },
  });
}
