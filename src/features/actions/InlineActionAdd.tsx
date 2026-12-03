import type { ActionSource } from '../../domain/actions';
/** The shared inline Add form keeps the existing submit and focus transaction. */
export function InlineActionAdd({
  type,
  areaId,
  cardId,
  prompt,
  draft,
  onDraft,
  onAdd,
}: {
  type: ActionSource['type'];
  areaId: string;
  cardId: string;
  prompt: string;
  draft: string;
  onDraft: (value: string) => void;
  onAdd: (value: string) => void;
}) {
  return (
    <form
      className="add"
      autoComplete="off"
      data-add={type}
      data-area={areaId}
      data-card={cardId}
      data-react-add=""
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onAdd(draft);
      }}
    >
      <input
        className="inline-text-edit"
        name="text"
        aria-label={prompt}
        placeholder={prompt}
        maxLength={250}
        required
        value={draft}
        onChange={(event) => onDraft(event.currentTarget.value)}
      />
      <button type="submit" aria-label="Add item" hidden={!draft.trim()}>
        +
      </button>
    </form>
  );
}
