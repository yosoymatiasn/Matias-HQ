import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { AvatarEditor } from '../features/profile/AvatarEditor';
export function mountAvatarEditor(bridge: HqBridge) {
  let root: Root | undefined, host: HTMLElement | undefined;
  return bridge.attachAvatarEditorRenderer({
    mount(fields, session) {
      host = fields;
      host.dataset.reactAvatarEditor = '';
      root = createRoot(host);
      let submit = () => false;
      flushSync(() =>
        root!.render(
          <AvatarEditor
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
      if (host) delete host.dataset.reactAvatarEditor;
      host = undefined;
    },
  });
}
