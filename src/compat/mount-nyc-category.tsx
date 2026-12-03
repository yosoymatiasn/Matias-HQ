import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { NycCategoryEditor } from '../features/nyc/NycCategoryEditor';

export function mountNycCategory(bridge: HqBridge) {
  let root: Root | undefined, host: HTMLElement | undefined;
  return bridge.attachNycCategoryRenderer({
    mount(hosts, session) {
      host = hosts.fields;
      host.dataset.reactNycCategory = '';
      root = createRoot(host);
      let submit = () => false;
      flushSync(() =>
        root!.render(
          <NycCategoryEditor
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
      if (host) delete host.dataset.reactNycCategory;
      host = undefined;
    },
  });
}
