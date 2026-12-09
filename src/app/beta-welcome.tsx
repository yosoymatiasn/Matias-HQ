import { currentRoute } from './navigation';
import { flushSync } from 'react-dom';
import { normalizeDisplayName } from '../domain/dashboard-greeting';
import { Welcome } from '../features/welcome/Welcome';
import { workspaceStorageKey } from '../persistence/workspace-storage';
import { setDisplayName } from '../runtime/account.js';
import { state } from '../runtime/app.js';
import { createRoot } from './react-root';

const welcomeSeenKey = 'personal-hq-welcome-seen';

export function shouldShowBetaWelcome(params: URLSearchParams) {
  if (params.has('sandbox-preview')) return false;
  if (location.hash || (currentRoute() && currentRoute() !== '#home')) return false;
  try {
    return (
      localStorage.getItem(welcomeSeenKey) === null &&
      localStorage.getItem(workspaceStorageKey) === null
    );
  } catch {
    return false;
  }
}

export function mountBetaWelcome() {
  if (document.querySelector('dialog[open]')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'hq-welcome';
  dialog.setAttribute('aria-labelledby', 'hq-welcome-title');
  document.body.append(dialog);
  const root = createRoot(dialog);
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const tapToFocus = window.matchMedia('(pointer: coarse)').matches;
  const restoreId = state.restoreId;
  let closing = false;
  let fade: Animation | undefined;

  const dispose = () => {
    fade?.cancel();
    dialog.close();
    root.unmount();
    dialog.remove();
  };
  const finish = (draft: string) => {
    if (closing) return;
    closing = true;

    const complete = () => {
      const name = normalizeDisplayName(draft);
      if (name && state.restoreId === restoreId) {
        setDisplayName(name);
        const heading = document.querySelector('[data-dashboard-greeting]');
        if (heading && !motion.matches) {
          flushSync(() => window.hqBridge?.updateDashboardHero(heading, { welcomeName: name }));
        }
      }
      try {
        localStorage.setItem(welcomeSeenKey, '1');
      } catch {
        // The visitor can still enter HQ when the browser blocks saving this preference.
      }
      dispose();
      const heading = document.querySelector<HTMLElement>('#main h1');
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
    };

    if (motion.matches) complete();
    else {
      fade = dialog.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 240,
        easing: 'ease-out',
        fill: 'forwards',
      });
      void fade.finished.then(complete, () => {});
    }
  };
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    finish('');
  });
  flushSync(() =>
    root.render(<Welcome motion={motion} tapToFocus={tapToFocus} onFinish={finish} />),
  );
  const initialFocus =
    (tapToFocus ? null : dialog.querySelector('input')) ?? dialog.querySelector('h2');
  initialFocus?.setAttribute('autofocus', '');
  dialog.showModal();
  return () => {
    if (dialog.isConnected) dispose();
  };
}
