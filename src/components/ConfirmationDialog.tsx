import type { ConfirmationView } from '../state/confirmation';
export function ConfirmationDialog({ view }: { view: ConfirmationView }) {
  return (
    <form method="dialog">
      <h2 id="hq-confirm-title">{view.message}</h2>
      <div className="dialog-actions">
        <button type="submit" value="cancel" autoFocus>
          Cancel
        </button>
        <button type="submit" value="confirm" className="primary" data-confirm-action="">
          {view.action}
        </button>
      </div>
    </form>
  );
}
