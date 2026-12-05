import { LinkVisual } from '../../components/links/LinkVisual';
import { describeLink } from '../../domain/links';
import type { NycViewSnapshot, NycViewAction } from '../../state/nyc-view';
export type NycAction = (action: NycViewAction, id?: string, opener?: HTMLElement) => void;
export function NycCategory({
  data,
  act,
}: {
  data: Extract<NycViewSnapshot, { kind: 'category' }>;
  act: NycAction;
}) {
  return (
    <>
      <span
        className="card-grid-grip"
        data-reorder-handle=""
        data-card-grid-grip=""
        aria-hidden="true"
      />
      <div className="panel-head portal-card-head">
        <h2>
          <LinkVisual
            visual={
              data.image
                ? { kind: 'photo', src: data.image }
                : data.icon
                  ? { kind: 'icon', text: data.icon }
                  : { kind: 'none' }
            }
          />
          {data.name}
        </h2>
        <div className="portal-card-actions">
          {data.editable && (
            <>
              <button
                type="button"
                className="portal-icon-button"
                data-react-nyc-button=""
                data-nyc-collapse={data.id}
                aria-expanded={!data.collapsed}
                aria-label={`Toggle ${data.name}`}
                aria-controls={`nyc-card-${data.id}`}
                hidden={data.filtered}
                onClick={() => act('collapse')}
              >
                <span className="disclosure-chevron" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="portal-icon-button card-options"
                data-react-nyc-button=""
                data-edit="nyc-category"
                data-id={data.id}
                aria-label={`Options for ${data.name}`}
                onClick={(e) => act('settings', undefined, e.currentTarget)}
              >
                ⋯
              </button>
            </>
          )}
        </div>
      </div>
      <div id={`nyc-card-${data.id}`} hidden={data.collapsed}>
        {data.entries.length > 0 && (
          <ul
            className={`nyc-list link-visual-list${data.grid ? ' link-visual-grid' : ''}`}
            data-reorder-group=""
            data-reorder-layout={data.grid ? 'grid' : undefined}
          >
            {data.entries.map((entry) => (
              <li key={entry.id} className="nyc-entry link-row" data-reorder-item={entry.id}>
                <div className="nyc-entry-copy">
                  <div className="nyc-entry-heading">
                    <a
                      className="nyc-entry-link link-row-target"
                      draggable={false}
                      href={entry.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <LinkVisual visual={describeLink(entry).visual} />
                      <span className="link-visual-text">{entry.name}</span>
                    </a>
                    <div className="nyc-entry-actions">
                      <button
                        type="button"
                        className="nyc-edit item-edit-button"
                        data-react-nyc-button=""
                        data-edit="nyc"
                        data-id={entry.id}
                        aria-label={`Edit ${entry.name}`}
                        title="Edit link"
                        aria-haspopup="dialog"
                        onClick={() => act('edit', entry.id)}
                      >
                        <span aria-hidden="true">✎</span>
                      </button>
                      <button
                        type="button"
                        className="nyc-edit nyc-star"
                        data-react-nyc-button=""
                        data-nyc-star={entry.id}
                        aria-pressed={entry.starred}
                        aria-label={`Star ${entry.name}`}
                        title="Toggle favorite"
                        onClick={() => act('star', entry.id)}
                      >
                        <span aria-hidden="true">{entry.starred ? '★' : '☆'}</span>
                      </button>
                    </div>
                  </div>
                  {entry.note && <p className="nyc-note">{entry.note}</p>}
                  {entry.detail && <p className="nyc-meta">{entry.detail}</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          className="add card-add-item"
          data-react-nyc-button=""
          data-edit="nyc"
          data-card={data.id}
          data-card-item-label="link"
          aria-label={`Add link to ${data.name.trim() || 'Card'}`}
          aria-haspopup="dialog"
          onClick={() => act('add')}
        >
          <span>Add link…</span>
          <span className="card-add-plus" aria-hidden="true">
            +
          </span>
        </button>
      </div>
    </>
  );
}
