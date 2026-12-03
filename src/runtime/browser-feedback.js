import { comparisonRenderers } from '../compat/rendering-mode';
import { dailyHistoryDialog } from './daily-history.js';
import { state } from './app.js';

export function confirmHqAction(message, action = 'Remove') {
  const modal = document.querySelector('#hq-confirm');
  if (modal.open) return Promise.resolve(false);
  const previousState = state;
  const react = window.hqBridge?.tryConfirmation(modal, {
    message,
    action,
  });
  if (!react && comparisonRenderers) {
    modal.querySelector('#hq-confirm-title').textContent = message;
    modal.querySelector('[data-confirm-action]').textContent = action;
  }
  modal.returnValue = '';
  return new Promise((resolve) => {
    modal.addEventListener(
      'close',
      () => {
        const accepted = modal.returnValue === 'confirm';
        if (accepted && state !== previousState)
          toast('HQ changed in another tab. Please try again.');
        if (!modal.open) window.hqBridge?.closeConfirmationView();
        resolve(accepted && state === previousState);
      },
      {
        once: true,
      },
    );
    modal.showModal();
    if (react) modal.querySelector('[value=cancel]').focus();
  });
}
export let toastTimer;
export const pendingUndo = [];
export function releaseDialogToast(closedDialog) {
  const container = document.querySelector('#toast');
  if (!closedDialog.open && container.parentElement === closedDialog)
    document.body.append(container);
}
export function toast(message, undo) {
  const now = Date.now();
  while (pendingUndo.length && pendingUndo[0].expires <= now) pendingUndo.shift();
  if (undo)
    pendingUndo.push({
      message,
      undo,
      expires: now + 10_000,
    });
  const notice = pendingUndo.at(-1);
  const container = document.querySelector('#toast');
  const action = document.querySelector('#toast-undo');
  const toastParent =
    document.querySelector('#editor[open]') ??
    (dailyHistoryDialog.open ? dailyHistoryDialog : document.body);
  if (container.parentElement && container.parentElement !== toastParent)
    toastParent.append(container);
  document.querySelector('#toast-message').textContent = notice?.message ?? message ?? '';
  action.hidden = !notice;
  action.onclick = notice
    ? () => {
        pendingUndo.pop();
        if (Date.now() < notice.expires) notice.undo();
        else toast();
      }
    : null;
  const show = Boolean(notice || message);
  container.classList.toggle('show', show);
  clearTimeout(toastTimer);
  if (show) toastTimer = setTimeout(() => toast(), notice ? notice.expires - now : 4500);
}
