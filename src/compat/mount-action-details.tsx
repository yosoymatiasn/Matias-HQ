import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import type { ActionDetailsHosts } from '../state/action-details';
import { ActionDetails } from '../features/actions/details/ActionDetails';

/** The editor draft survives board renders; the native dialog retains submission and focus return. */
export function mountActionDetails(bridge: HqBridge) {
  let root: Root | undefined, hosts: ActionDetailsHosts | undefined;
  return bridge.attachActionDetailsRenderer({
    mount(next, session) {
      hosts = next;
      hosts.fields.dataset.reactActionDetails = '';
      root = createRoot(hosts.fields);
      let submit = () => false;
      flushSync(() =>
        root!.render(
          <ActionDetails
            hosts={next}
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
      if (hosts) delete hosts.fields.dataset.reactActionDetails;
      hosts = undefined;
    },
  });
}
