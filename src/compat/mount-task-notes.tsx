import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { TaskNotes } from '../features/actions/TaskNotes';
export function mountTaskNotes(bridge: HqBridge) {
  let root: Root | undefined,
    host: HTMLDialogElement | undefined,
    original: ChildNode[] = [];
  return bridge.attachTaskNotesRenderer({
    mount(next, session) {
      host = next;
      original = Array.from(host.childNodes);
      host.replaceChildren();
      host.dataset.reactTaskNotes = '';
      root = createRoot(host);
      flushSync(() => root!.render(<TaskNotes session={session} />));
    },
    unmount() {
      root?.unmount();
      root = undefined;
      if (host) {
        delete host.dataset.reactTaskNotes;
        host.replaceChildren(...original);
      }
      host = undefined;
      original = [];
    },
  });
}
