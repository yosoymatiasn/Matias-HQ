import type { CSSProperties } from 'react';
import type { GallerySettings as GalleryProjection, CardSetting } from '../../state/card-settings';
import { ChoiceField } from './ChoiceField';
export function GallerySettings({
  gallery,
  change,
}: {
  gallery: GalleryProjection;
  change(name: CardSetting, value: string): void;
}) {
  const crop = (photo: { x: number; y: number }) =>
    ({ '--photo-x': `${photo.x}%`, '--photo-y': `${photo.y}%` }) as CSSProperties;
  return (
    <div className="gallery-card-settings">
      <ChoiceField
        name="galleryFrame"
        label="Frame"
        gallery
        options={gallery.frames}
        value={gallery.frame}
        onChange={(value) => change('galleryFrame', value)}
      />
      {gallery.multi && (
        <ChoiceField
          name="galleryThumbnailSize"
          label="Thumbnail size"
          gallery
          options={gallery.sizes}
          value={gallery.size}
          onChange={(value) => change('galleryThumbnailSize', value)}
        />
      )}
      {gallery.photos.length > 0 && (
        <div className="gallery-display-preview" data-gallery-settings-preview aria-hidden="true">
          {gallery.single ? (
            <img
              className="gallery-single-setting-preview photo-frame-image"
              src={gallery.photos[0].image}
              alt=""
              data-photo-frame={gallery.shape}
              style={crop(gallery.photos[0])}
            />
          ) : (
            <div
              className="profile-gallery"
              data-gallery-shape={gallery.shape}
              data-gallery-size={gallery.size}
              data-gallery-strip={gallery.strip ? '' : undefined}
              style={{ '--gallery-photo-count': gallery.photos.length } as CSSProperties}
            >
              {gallery.photos.map((photo, index) => (
                <div className="profile-shot" key={index}>
                  <div className="profile-shot-frame">
                    {photo.image ? (
                      <img src={photo.image} alt="" style={crop(photo)} />
                    ) : (
                      <span className="profile-shot-link">↗</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
