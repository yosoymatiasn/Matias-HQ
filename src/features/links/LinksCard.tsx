import type { LinksServices } from './services';
import { CardAddButton } from '../../components/cards/CardAddButton';
import { LinkVisual } from '../../components/links/LinkVisual';
import { describeLink } from '../../domain/links';
import type { CardFeatureProps } from '../../state/contracts';
import { useLinks } from '../../state/use-links';

/** Legacy owns the card wrapper/drag controller; React owns the keyed link rows. */
export function LinksCard({ bridge, source }: CardFeatureProps<LinksServices>) {
  const card = useLinks(bridge, source);
  if (!card) return null;
  return (
    <>
      {card.items.length > 0 && (
        <div
          className={`links link-visual-list${card.layout === 'grid' ? ' link-visual-grid' : ''}`}
          data-reorder-group=""
          data-reorder-layout={card.layout === 'grid' ? 'grid' : undefined}
          data-reorder-list="link"
          data-reorder-area={source.ownerId}
          data-reorder-card={source.cardId}
        >
          {card.items.map((link) => {
            const view = describeLink(link);
            return (
              <div className="resource link-row" data-reorder-item={link.id} key={link.id}>
                <a
                  className="link-row-target"
                  draggable={false}
                  href={link.url}
                  target={view.external ? '_blank' : undefined}
                  rel={view.external ? 'noopener noreferrer' : undefined}
                >
                  <LinkVisual visual={view.visual} />
                  <span className="link-visual-text">
                    {link.name}
                    <small>{view.subtitle}</small>
                  </span>
                </a>
                <button
                  type="button"
                  className="portal-icon-button item-edit-button"
                  aria-label={`Edit ${link.name}`}
                  data-edit="link"
                  data-card={source.cardId}
                  data-id={link.id}
                  aria-haspopup="dialog"
                  onClick={(event) => {
                    event.stopPropagation();
                    bridge.openLinkEditor(source, link.id);
                  }}
                >
                  <span aria-hidden="true">✎</span>
                </button>
              </div>
            );
          })}
        </div>
      )}
      {(!card.compact || !card.items.length) && (
        <CardAddButton
          cardId={source.cardId}
          label={card.label}
          onClick={() => bridge.openLinkEditor(source)}
        />
      )}
    </>
  );
}
