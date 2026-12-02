interface CardAddButtonProps {
  cardId: string;
  label: string;
  onClick(): void;
}

/** Retains the existing dialog/focus-return attributes and visual treatment. */
export function CardAddButton({ cardId, label, onClick }: CardAddButtonProps) {
  return (
    <button
      type="button"
      className="add card-add-item"
      data-edit="link"
      data-card={cardId}
      data-card-item-label="link"
      aria-label={`Add link to ${label}`}
      aria-haspopup="dialog"
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
    >
      <span>Add link…</span>
      <span className="card-add-plus" aria-hidden="true">
        +
      </span>
    </button>
  );
}
