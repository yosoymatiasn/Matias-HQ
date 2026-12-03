import type { GalleryServices } from './services';
import { useCallback, useSyncExternalStore } from 'react';
import type { CSSProperties } from 'react';

import type { GalleryCardTarget, GalleryPhoto } from '../../state/gallery-card';

function PhotoTile({
  photo,
  label,
  title,
  featured,
  cardId,
  open,
}: {
  photo: GalleryPhoto;
  label: string;
  title: string;
  featured: boolean;
  cardId: string;
  open: (id: string, action: 'view' | 'edit') => void;
}) {
  const name = photo.title || label;
  const caption = photo.title && (!featured || photo.title !== title);
  const target = { 'data-card': cardId, 'data-id': photo.id, 'data-react-gallery-button': '' };
  return (
    <article className="profile-shot" data-reorder-item={photo.id}>
      <div className="profile-shot-frame">
        {photo.preview ? (
          <button
            type="button"
            className="profile-shot-view"
            data-edit="view-gallery-photo"
            data-reorder-button={featured ? undefined : ''}
            {...target}
            aria-label={`View ${name}`}
            aria-haspopup="dialog"
            onClick={() => open(photo.id, 'view')}
          >
            <img
              src={photo.preview}
              alt=""
              className={featured ? 'photo-frame-image' : undefined}
              data-photo-frame={featured ? photo.frame.shape : undefined}
              style={
                {
                  '--photo-x': `${photo.frame.x}%`,
                  '--photo-y': `${photo.frame.y}%`,
                } as CSSProperties
              }
              draggable={false}
              loading="lazy"
            />
          </button>
        ) : photo.url ? (
          <a
            className="profile-shot-link"
            href={photo.url}
            draggable={false}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open original for ${name}`}
          >
            ↗
          </a>
        ) : null}
        <button
          type="button"
          className="profile-shot-edit item-edit-button"
          data-edit="profile-item"
          {...target}
          aria-label={`Edit ${name}`}
          title={`Edit ${label}`}
          aria-haspopup="dialog"
          onClick={() => open(photo.id, 'edit')}
        >
          <span aria-hidden="true">✎</span>
        </button>
      </div>
      {(caption || photo.detail) && (
        <div className="profile-shot-caption">
          {caption && <strong>{photo.title}</strong>}
          {photo.detail && <p>{photo.detail}</p>}
        </div>
      )}
    </article>
  );
}
export function GalleryCard({
  bridge,
  target,
}: {
  bridge: GalleryServices;
  target: GalleryCardTarget;
}) {
  const read = useCallback(() => bridge.getGalleryCard(target), [bridge, target]);
  const data = useSyncExternalStore(bridge.subscribe, read);
  if (!data) return null;
  if (!data.items) return <p className="empty">Gallery unavailable.</p>;
  if (!data.items.length)
    return (
      <button
        type="button"
        className="add card-add-item"
        data-edit="profile-item"
        data-card={target.cardId}
        data-card-item-label={data.label}
        data-react-gallery-button=""
        aria-label={`Add ${data.label} to ${data.cardLabel}`}
        aria-haspopup="dialog"
        onClick={() => bridge.openGalleryItem(target, undefined, 'edit')}
      >
        <span>Add {data.label}…</span>
        <span className="card-add-plus" aria-hidden="true">
          +
        </span>
      </button>
    );
  return (
    <div
      className="profile-gallery"
      data-featured-photo={data.featured ? '' : undefined}
      data-gallery-shape={data.featured ? undefined : data.shape}
      data-gallery-size={data.featured ? undefined : data.size}
      style={
        data.featured
          ? undefined
          : ({ '--gallery-photo-count': data.items.length } as CSSProperties)
      }
      data-gallery-strip={data.strip ? '' : undefined}
      data-reorder-scroll={data.strip ? 'horizontal' : undefined}
      data-reorder-group=""
      data-reorder-list="card-item"
      data-reorder-area={target.ownerId}
      data-reorder-card={target.cardId}
      data-reorder-layout="grid"
    >
      {data.items.map((photo) => (
        <PhotoTile
          key={photo.id}
          photo={photo}
          label={data.label}
          title={data.title}
          featured={data.featured}
          cardId={target.cardId}
          open={(id, action) => bridge.openGalleryItem(target, id, action)}
        />
      ))}
    </div>
  );
}
