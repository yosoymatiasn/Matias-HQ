import { createRoot } from './react-root';
import { GettingStartedSteps } from '../features/help/HelpPage';

export function mountBetaHelp() {
  const root = document.documentElement;
  const dialog = document.querySelector<HTMLDialogElement>('#hq-help')!;
  const steps = createRoot(dialog.querySelector<HTMLElement>('[data-hq-help-steps]')!);
  const controller = new AbortController();
  const { signal } = controller;
  root.dataset.hqBeta = '';
  steps.render(<GettingStartedSteps />);

  document.addEventListener(
    'click',
    (event) => {
      if (!(event.target instanceof Element)) return;
      if (event.target.closest('[data-open-hq-help]') && !dialog.open) {
        dialog.showModal();
      }
    },
    { signal },
  );
  dialog.querySelector('a')!.addEventListener('click', () => dialog.close(), { signal });

  return () => {
    controller.abort();
    if (dialog.open) dialog.close();
    steps.unmount();
    delete root.dataset.hqBeta;
  };
}
