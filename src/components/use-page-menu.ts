import { useLayoutEffect, useRef } from 'react';
import { usePageRefreshState } from '../state/page-refresh';

/** Page menus reset on full refresh; listeners belong to the mounted menu instance. */
export function usePageMenu(ignoreEscapeInDialog: boolean) {
  const ref = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = usePageRefreshState(false);
  useLayoutEffect(() => {
    const click = (event: MouseEvent) => {
      if (ref.current?.open && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || !ref.current?.open) return;
      if (ignoreEscapeInDialog && document.querySelector('dialog[open]')) return;
      if (ignoreEscapeInDialog) event.preventDefault();
      setOpen(false);
      ref.current.querySelector('summary')?.focus({ preventScroll: ignoreEscapeInDialog });
    };
    document.addEventListener('click', click);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('click', click);
      document.removeEventListener('keydown', key);
    };
  }, [ignoreEscapeInDialog, setOpen]);
  return {
    ref,
    close: () => {
      // The action can run before the native toggle event updates React state.
      if (ref.current) ref.current.open = false;
      setOpen(false);
    },
    disclosure: {
      open,
      onToggle: (event: React.ToggleEvent<HTMLDetailsElement>) => {
        if (event.currentTarget.isConnected) setOpen(event.currentTarget.open);
      },
    },
  };
}
