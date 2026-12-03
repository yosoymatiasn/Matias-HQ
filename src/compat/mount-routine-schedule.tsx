import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { RoutineScheduleFields } from '../features/routines/RoutineScheduleFields';

export function mountRoutineSchedule(bridge: HqBridge) {
  let root: Root | undefined, host: HTMLElement | undefined;
  return bridge.attachRoutineScheduleRenderer({
    mount(next, session) {
      host = next;
      host.dataset.reactOwned = '';
      host.dataset.reactRoutineSchedule = '';
      root = createRoot(host);
      flushSync(() =>
        root!.render(<RoutineScheduleFields schedule={session.initial} change={session.change} />),
      );
    },
    unmount() {
      root?.unmount();
      root = undefined;
      if (host) {
        delete host.dataset.reactOwned;
        delete host.dataset.reactRoutineSchedule;
      }
      host = undefined;
    },
  });
}
