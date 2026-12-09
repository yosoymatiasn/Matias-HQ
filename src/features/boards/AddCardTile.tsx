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
    <AddTile
      id={dashboard ? 'dashboard-add-card' : undefined}
      action={action}
      label={label}
      onAdd={(opener) => bridge.openPageEditor(target, action, opener)}
    />
  );
}

export function AddTile({
  id,
  action,
  label,
  onAdd,
}: {
  id?: string;
  action: 'new-card' | 'new-nyc-category' | 'new-person';
  label: string;
  onAdd(opener: HTMLButtonElement): void;
}) {
  return (
    <div className="portal-card-footer">
      <button
        type="button"
        className="panel portal-add-card"
        id={id}
        data-edit={action}
        aria-haspopup="dialog"
        onClick={(event) => {
          event.stopPropagation();
          onAdd(event.currentTarget);
        }}
      >
        <span aria-hidden="true">+</span>
        <span>{label}</span>
      </button>
    </div>
  );
}
