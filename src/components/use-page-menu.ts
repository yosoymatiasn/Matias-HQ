import { useCallback, useLayoutEffect, useRef } from 'react';
import { usePageRefreshState } from '../state/page-refresh';

/** Page menus reset on full refresh; listeners belong to the mounted menu instance. */
export function usePageMenu(ignoreEscapeInDialog: boolean) {
  const ref = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = usePageRefreshState(false);
  const close = useCallback(() => {
    // A close can arrive before the native toggle event updates React state.
    if (ref.current) ref.current.open = false;
    setOpen(false);
  }, [setOpen]);
  useLayoutEffect(() => {
    const click = (event: MouseEvent) => {
      if (ref.current?.open && !ref.current.contains(event.target as Node)) close();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || !ref.current?.open) return;
      if (ignoreEscapeInDialog && document.querySelector('dialog[open]')) return;
      if (ignoreEscapeInDialog) event.preventDefault();
      close();
      ref.current.querySelector('summary')?.focus({ preventScroll: ignoreEscapeInDialog });
    };
    document.addEventListener('click', click);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('click', click);
      document.removeEventListener('keydown', key);
    };
  }, [ignoreEscapeInDialog, close]);
  return {
    ref,
    close,
    disclosure: {
      open,
      onToggle: (event: React.ToggleEvent<HTMLDetailsElement>) => {
        if (event.currentTarget.isConnected) setOpen(event.currentTarget.open);
      },
    },
  };
}
