import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { QuickDateFields } from '../features/actions/QuickDateFields';

export function mountQuickDate(bridge: HqBridge) {
  let root: Root | undefined;
  let host: HTMLFormElement | undefined;
  return bridge.attachQuickDateRenderer({
    mount(form, session) {
      host = form;
      host.dataset.reactQuickDate = '';
      root = createRoot(form);
      flushSync(() => root!.render(<QuickDateFields form={form} session={session} />));
    },
    unmount(form) {
      if (form !== host) return;
      root?.unmount();
      root = undefined;
      delete form.dataset.reactQuickDate;
      host = undefined;
    },
  });
}
