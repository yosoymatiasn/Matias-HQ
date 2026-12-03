// @ts-check

export function createConfirmationBridge() {
  /** @type {import('../../state/confirmation').ConfirmationRenderer | undefined} */
  let confirmationRenderer;
  function closeConfirmationView() {
    confirmationRenderer?.unmount();
  }
  function cancelConfirmationView() {
    const modal = /** @type {HTMLDialogElement} */ (document.querySelector('#hq-confirm'));
    modal.returnValue = '';
    modal.close();
    closeConfirmationView();
  }
  /** @type {Pick<import('../../state/contracts').HqBridge, "tryConfirmation" | "closeConfirmationView" | "attachConfirmationRenderer">} */
  const commands = {
    tryConfirmation(host, view) {
      if (!confirmationRenderer) return false;
      closeConfirmationView();
      confirmationRenderer.render(host, view);
      return true;
    },
    closeConfirmationView,
    attachConfirmationRenderer(next) {
      cancelConfirmationView();
      confirmationRenderer = next;
      return () => {
        if (confirmationRenderer !== next) return;
        cancelConfirmationView();
        confirmationRenderer = undefined;
      };
    },
  };
  return commands;
}
