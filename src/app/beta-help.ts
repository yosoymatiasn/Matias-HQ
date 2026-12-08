import { exportHqBackup, importHqBackup } from '../runtime/backup.js';

export function mountBetaHelp() {
  const root = document.documentElement;
  const dialog = document.querySelector<HTMLDialogElement>('#hq-help')!;
  const file = dialog.querySelector<HTMLInputElement>('input[type=file]')!;
  const controller = new AbortController();
  const { signal } = controller;
  root.dataset.hqBeta = '';

  document.addEventListener(
    'click',
    (event) => {
      if (event.target instanceof Element && event.target.closest('[data-open-hq-help]')) {
        if (!dialog.open) dialog.showModal();
      }
    },
    { signal },
  );
  dialog.querySelector('[data-help-export]')!.addEventListener(
    'click',
    () => {
      dialog.close();
      exportHqBackup();
    },
    { signal },
  );
  dialog
    .querySelector('[data-help-restore]')!
    .addEventListener('click', () => file.click(), { signal });
  file.addEventListener(
    'change',
    (event) => {
      if (!file.files?.length) return;
      dialog.close();
      void importHqBackup(event);
    },
    { signal },
  );

  return () => {
    controller.abort();
    if (dialog.open) dialog.close();
    delete root.dataset.hqBeta;
  };
}
