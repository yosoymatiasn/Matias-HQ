import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { WeatherForecast } from '../features/weather/WeatherForecast';
export function mountWeatherForecast(bridge: HqBridge) {
  let root: Root | undefined,
    host: HTMLDialogElement | undefined,
    original: ChildNode[] = [];
  return bridge.attachWeatherForecastRenderer({
    render(next, view) {
      if (!root) {
        host = next;
        original = Array.from(host.childNodes);
        host.replaceChildren();
        host.dataset.reactWeatherForecast = '';
        root = createRoot(host);
      }
      flushSync(() => root!.render(<WeatherForecast view={view} />));
    },
    unmount() {
      root?.unmount();
      root = undefined;
      if (host) {
        delete host.dataset.reactWeatherForecast;
        host.replaceChildren(...original);
      }
      host = undefined;
      original = [];
    },
  });
}
