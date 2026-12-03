import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { FocusEditor } from '../features/focus/FocusEditor';
export function mountFocusEditor(bridge: HqBridge) {
  let root: Root | undefined, host: HTMLElement | undefined;
  return bridge.attachFocusEditorRenderer({
    mount(fields, session) {
      host = fields;
      fields.dataset.reactFocusEditor = '';
      root = createRoot(fields);
      let submit = () => false;
      flushSync(() =>
        root!.render(
          <FocusEditor
            fields={fields}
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
      if (host) delete host.dataset.reactFocusEditor;
      host = undefined;
    },
  });
}
