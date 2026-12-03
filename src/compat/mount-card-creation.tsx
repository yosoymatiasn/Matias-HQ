import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { CardCreation } from '../features/card-settings/CardCreation';

export function mountCardCreation(bridge: HqBridge) {
  let root: Root | undefined, host: HTMLElement | undefined;
  return bridge.attachCardCreationRenderer({
    mount(hosts, session) {
      host = hosts.fields;
      host.dataset.reactCardCreation = '';
      root = createRoot(host);
      let submit = () => false;
      flushSync(() =>
        root!.render(
          <CardCreation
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
      if (host) delete host.dataset.reactCardCreation;
      host = undefined;
    },
  });
}
