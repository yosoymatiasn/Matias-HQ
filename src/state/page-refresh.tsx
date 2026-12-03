import { createContext, useContext, useState, useCallback } from 'react';
import type { Dispatch, SetStateAction } from 'react';

/** A full page transaction resets transient editors; store notifications do not. */
export const PageRefresh = createContext<object | undefined>(undefined);

/** Preserve the original full-refresh reset without destroying the component or its DOM. */
export function usePageRefreshState<T>(initial: T): [T, Dispatch<SetStateAction<T>>] {
  const refresh = useContext(PageRefresh);
  const [state, setState] = useState({ refresh, value: initial });
  const current = state.refresh === refresh ? state : { refresh, value: initial };
  if (current !== state) setState(current);
  const setValue = useCallback<Dispatch<SetStateAction<T>>>(
    (next) =>
      setState((previous) => ({
        refresh: previous.refresh,
        value: typeof next === 'function' ? (next as (value: T) => T)(previous.value) : next,
      })),
    [],
  );
  return [current.value, setValue];
}
