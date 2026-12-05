import type { ReactNode } from 'react';
import type { BoardCardView } from '../../state/card-board';

/** React owns the element; the shared grid controller owns measured position and drag styles. */
export function CardFrame({
  card,
  layoutOrder,
  children,
}: {
  card: BoardCardView;
  layoutOrder: number;
  children: ReactNode;
}) {
  return (
    <section
      className={card.className}
      data-card-tint={card.tint}
      data-card-width={card.half ? 'half' : undefined}
      data-half-card-type={card.half ? card.kind : undefined}
      data-card-wide={card.wide ? '' : undefined}
      data-card-compact={card.compact ? '' : undefined}
      data-gallery-fill={card.fill ? '' : undefined}
      data-reorder-item={card.placementId}
      data-grid-layout-order={layoutOrder}
      data-reorder-handle-only=""
      data-card-default-column={card.column}
      data-dashboard-pin={card.pinId}
      data-task-drop-area={card.transferable ? card.source.ownerId : undefined}
      data-task-drop-card={card.transferable ? card.source.cardId : undefined}
      data-dashboard-routine={card.availability ? card.source.ownerId : undefined}
      data-routine-card={card.availability ? card.source.cardId : undefined}
      hidden={card.hidden}
      lang={card.spanish ? 'es-AR' : undefined}
      data-reading-default-tint={card.spanish && card.defaultReadingTint ? '' : undefined}
      data-react-card-frame=""
    >
      <span
        className="card-grid-grip"
        data-reorder-handle=""
        data-card-grid-grip=""
        tabIndex={0}
        role="group"
        aria-label="Card position"
        aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
        title="Move card with Alt + arrow"
      />
      {children}
    </section>
  );
}
