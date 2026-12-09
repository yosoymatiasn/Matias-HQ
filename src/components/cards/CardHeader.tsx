import { routeHref } from '../../app/navigation';
import type { CardsServices } from './services';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { CardFeatureProps } from '../../state/contracts';
import {
  checklistTitle,
  type CardHeaderSnapshot,
  type CardHeaderVariant,
} from '../../domain/cards';
import { LinkVisual } from '../links/LinkVisual';

interface HeaderProps extends CardFeatureProps<CardsServices> {
  pinId?: string;
  variant?: CardHeaderVariant;
}

function CardTitle({
  bridge,
  source,
  card,
}: CardFeatureProps<CardsServices> & { card: CardHeaderSnapshot }) {
  const [editing, setEditing] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const detach = useRef<(() => void) | undefined>(undefined);
  const focusAfterEdit = useRef(false);
  useEffect(() => () => detach.current?.(), []);
  useLayoutEffect(() => {
    if (editing && input.current) {
      input.current.focus({ preventScroll: true });
      input.current.setSelectionRange(input.current.value.length, input.current.value.length);
    } else if (focusAfterEdit.current) {
      focusAfterEdit.current = false;
      button.current?.focus({ preventScroll: true });
    }
  }, [editing]);
  const begin = () => {
    detach.current = bridge.attachTitleEdit(({ cancel, restoreFocus }) => {
      if (!cancel && input.current) bridge.renameCard(source, input.current.value, card.restoreId);
      focusAfterEdit.current = Boolean(restoreFocus);
      setEditing(false);
    });
    input.current!.value = card.kind === 'check-ins' ? card.label : card.title;
    setEditing(true);
  };
  const checklist = card.kind === 'tasks';
  const title = checklist || card.kind === 'check-ins' ? card.label : card.title;
  const empty = !title.trim();
  return (
    <h2
      className="inline-card-heading"
      role={empty ? 'presentation' : undefined}
      aria-label={empty ? undefined : title}
    >
      {card.image ? (
        <LinkVisual visual={{ kind: 'photo', src: card.image }} />
      ) : card.icon ? (
        <LinkVisual visual={{ kind: 'icon', text: card.icon }} />
      ) : null}
      <span
        className="inline-card-title"
        data-title-portal={source.ownerId}
        data-title-card={source.cardId}
        data-empty={empty ? '' : undefined}
        data-editing={editing ? '' : undefined}
      >
        <button
          ref={button}
          type="button"
          className="inline-card-title-text"
          data-edit-card-title=""
          aria-label={empty ? 'Add card title' : `Rename ${title}`}
          onClick={(event) => {
            event.stopPropagation();
            begin();
          }}
        >
          {empty ? 'Add title…' : title}
        </button>
        <textarea
          ref={input}
          className="inline-card-title-input inline-text-edit"
          aria-label="Card title"
          rows={1}
          maxLength={250}
          placeholder={checklist ? checklistTitle : 'Add title…'}
          hidden={!editing}
          onBlur={() => {
            if (editing) bridge.finishTitleEdit();
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || !['Enter', 'Escape'].includes(event.key)) return;
            event.preventDefault();
            event.stopPropagation();
            bridge.finishTitleEdit({ cancel: event.key === 'Escape', restoreFocus: true });
          }}
        />
      </span>
    </h2>
  );
}

/** Owns this header's contents; the outer panel and native dialog retain their owners. */
export function CardHeader({ bridge, source, pinId, variant = 'standard' }: HeaderProps) {
  const getSnapshot = useCallback(
    () => bridge.getCardHeader(source, pinId, variant),
    [bridge, source, pinId, variant],
  );
  const card = useSyncExternalStore(bridge.subscribe, getSnapshot);
  if (!card) return null;
  const title = <CardTitle bridge={bridge} source={source} card={card} />;
  return (
    <>
      {card.origin || card.progress ? (
        <div className="portal-card-heading">
          {title}
          {card.origin && (
            <a
              className="dashboard-card-origin"
              href={routeHref(card.origin.href)}
              data-no-reorder=""
            >
              {card.origin.label} <span aria-hidden="true">›</span>
            </a>
          )}
          {card.progress && <small>{card.progress}</small>}
        </div>
      ) : (
        title
      )}
      {card.variant === 'scheduled-routine' ? (
        <button
          type="button"
          className="portal-icon-button"
          data-edit="dashboard-routine"
          data-id={source.ownerId}
          data-card={source.cardId}
          aria-label={`Dashboard schedule for ${card.label}`}
          title="Dashboard schedule"
          onClick={(event) => {
            event.stopPropagation();
            bridge.openRoutineSchedule(source, event.currentTarget);
          }}
        >
          <span aria-hidden="true">◷</span>
        </button>
      ) : (
        <div className="portal-card-actions">
          {card.addPhotoLabel && (
            <button
              type="button"
              className="portal-icon-button"
              data-edit="profile-item"
              data-card={source.cardId}
              aria-label={`Add ${card.addPhotoLabel}`}
              title={`Add ${card.addPhotoLabel}`}
              aria-haspopup="dialog"
              onClick={(event) => {
                event.stopPropagation();
                bridge.addCardPhoto(source, pinId);
              }}
            >
              <span aria-hidden="true">+</span>
            </button>
          )}
          <button
            type="button"
            className="portal-icon-button card-options"
            data-edit="card-settings"
            data-card={source.cardId}
            aria-label={`Options for ${card.label}`}
            title="Card options"
            onClick={(event) => {
              event.stopPropagation();
              bridge.openCardSettings(source, pinId, event.currentTarget);
            }}
          >
            <span aria-hidden="true">⋯</span>
          </button>
        </div>
      )}
    </>
  );
}
