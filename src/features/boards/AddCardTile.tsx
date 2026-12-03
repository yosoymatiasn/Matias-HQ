import type { BoardsServices } from './services';

import type { PageTarget } from '../../state/page-view';
export function AddCardTile({
  bridge,
  target,
  dashboard = false,
  action = 'new-card',
  label = 'Add card',
}: {
  bridge: BoardsServices;
  target: PageTarget;
  dashboard?: boolean;
  action?: 'new-card' | 'new-nyc-category';
  label?: string;
}) {
  return (
    <div className="portal-card-footer">
      <button
        type="button"
        className="panel portal-add-card"
        id={dashboard ? 'dashboard-add-card' : undefined}
        data-edit={action}
        aria-haspopup="dialog"
        onClick={(event) => {
          event.stopPropagation();
          bridge.openPageEditor(target, action, event.currentTarget);
        }}
      >
        <span aria-hidden="true">+</span> {label}
      </button>
    </div>
  );
}
