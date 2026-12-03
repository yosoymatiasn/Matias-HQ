import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { WeatherLocations } from '../features/weather/WeatherLocations';
export function mountWeatherLocations(bridge: HqBridge) {
  let root: Root | undefined,
    host: HTMLDialogElement | undefined,
    original: ChildNode[] = [];
  return bridge.attachWeatherLocationsRenderer({
    render(next, session, view) {
      if (!root) {
        host = next;
        original = Array.from(host.childNodes);
        host.replaceChildren();
        host.dataset.reactWeatherLocations = '';
        root = createRoot(host);
      }
      flushSync(() => root!.render(<WeatherLocations session={session} view={view} />));
    },
    unmount() {
      root?.unmount();
      root = undefined;
      if (host) {
        delete host.dataset.reactWeatherLocations;
        host.replaceChildren(...original);
      }
      host = undefined;
      original = [];
    },
  });
}
