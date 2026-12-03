import { StrictMode } from 'react';
import { createRoot as createReactRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';

/** Development mounts exercise effect/ref cleanup; production uses the same component tree. */
export function createRoot(container: Element | DocumentFragment): Root {
  const root = createReactRoot(container);
  return {
    render(children) {
      root.render(import.meta.env.DEV ? <StrictMode>{children}</StrictMode> : children);
    },
    unmount() {
      root.unmount();
    },
  };
}
