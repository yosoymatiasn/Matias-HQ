import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { NotesCard } from '../features/notes/NotesCard';
import type { HqBridge } from '../state/contracts';

/** Each host belongs to legacy rendering; only its contents belong to React. */
export function mountNotes(bridge: HqBridge) {
  const roots = new Map<HTMLElement, Root>();

  return bridge.attachRenderer({
    mount() {
      document.querySelectorAll<HTMLElement>('[data-react-note]').forEach((host) => {
        if (roots.has(host)) return;
        const { noteOwner, noteCard } = host.dataset;
        if (noteOwner === undefined || noteCard === undefined) return;
        const root = createRoot(host);
        roots.set(host, root);
        host.dataset.reactOwned = '';
        // Legacy layout measures immediately after render. Commit the real card first.
        flushSync(() =>
          root.render(<NotesCard bridge={bridge} ownerId={noteOwner} cardId={noteCard} />),
        );
      });
    },
    unmount() {
      roots.forEach((root, host) => {
        root.unmount();
        delete host.dataset.reactOwned;
      });
      roots.clear();
    },
  });
}
