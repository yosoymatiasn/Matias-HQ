import type { HqBridge } from '../state/contracts';
import type { PageRenderer } from '../state/page-view';
import { projectPageView, openPageEditor } from '../runtime/page-view.js';

/** Coordinates page ownership; feature commands do not create or destroy React roots. */
export function createPageController(render: () => void, finishEdits: () => void) {
  let renderer: PageRenderer | undefined;
  const commands: Pick<
    HqBridge,
    'tryPageView' | 'attachPageRenderer' | 'openPageEditor' | 'releasePage'
  > = {
    tryPageView(context) {
      if (!renderer) return false;
      const view = projectPageView(context);
      if (!view) return false;
      renderer.render(view);
      return true;
    },
    attachPageRenderer(next) {
      renderer?.unmount();
      renderer = next;
      render();
      return () => {
        if (renderer !== next) return;
        finishEdits();
        next.unmount();
        renderer = undefined;
        render();
      };
    },
    openPageEditor,
    releasePage() {
      renderer?.unmount();
    },
  };
  return {
    commands,
    prepareUpdate() {
      renderer?.prepareUpdate?.();
    },
  };
}
