import { useLayoutEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import type { AvatarEditorSession } from '../../state/avatar-editor';
export function AvatarEditor({
  session,
  registerSubmit,
}: {
  session: AvatarEditorSession;
  registerSubmit(callback: () => boolean): void;
}) {
  const { opening } = session;
  const [selected, setSelected] = useState(opening.current);
  const [crop, setCrop] = useState({ ...opening.crop });
  const choice = opening.photos[selected];
  useLayoutEffect(() => {
    registerSubmit(() => session.commit({ mediaId: choice?.id, crop }));
    return () => registerSubmit(() => false);
  }, [registerSubmit, session, choice, crop]);
  function choose(index: number) {
    setSelected(index);
    setCrop({ ...(index === opening.current ? opening.crop : opening.defaultCrop) });
  }
  return (
    <>
      <div className="avatar-picker-preview-row">
        <div
          className="account-avatar avatar-picker-preview"
          data-avatar-preview=""
          aria-hidden="true"
        >
          {choice ? (
            <img
              className="avatar-photo"
              src={choice.image}
              alt=""
              draggable={false}
              style={
                {
                  '--avatar-x': `${crop.x}%`,
                  '--avatar-y': `${crop.y}%`,
                  '--avatar-zoom': crop.zoom / 100,
                } as CSSProperties
              }
            />
          ) : (
            <span aria-hidden="true">HQ</span>
          )}
        </div>
        <fieldset
          className="avatar-picker-crop"
          aria-label="Crop"
          data-avatar-crop=""
          hidden={!choice}
        >
          <label>
            Zoom
            <input
              type="range"
              name="avatarZoom"
              min={100}
              max={300}
              value={crop.zoom}
              onChange={(event) => setCrop({ ...crop, zoom: event.currentTarget.valueAsNumber })}
            />
          </label>
          <label>
            Horizontal position
            <input
              type="range"
              name="avatarX"
              min={0}
              max={100}
              value={crop.x}
              onChange={(event) => setCrop({ ...crop, x: event.currentTarget.valueAsNumber })}
            />
          </label>
          <label>
            Vertical position
            <input
              type="range"
              name="avatarY"
              min={0}
              max={100}
              value={crop.y}
              onChange={(event) => setCrop({ ...crop, y: event.currentTarget.valueAsNumber })}
            />
          </label>
        </fieldset>
      </div>
      <fieldset className="avatar-picker-options">
        <legend>Choose a photo</legend>
        <div className="avatar-picker-gallery">
          <label className="avatar-picker-option">
            <input
              type="radio"
              name="avatarChoice"
              value={-1}
              checked={selected === -1}
              onChange={() => choose(-1)}
            />
            <span className="avatar-picker-thumbnail" aria-hidden="true">
              HQ
            </span>
            <span className="visually-hidden">Use default avatar</span>
          </label>
          {opening.photos.map((photo, index) => (
            <label className="avatar-picker-option" key={photo.id}>
              <input
                type="radio"
                name="avatarChoice"
                value={index}
                checked={selected === index}
                onChange={() => choose(index)}
              />
              <span className="avatar-picker-thumbnail" aria-hidden="true">
                <img src={photo.image} alt="" loading="lazy" />
              </span>
              <span className="visually-hidden">{photo.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {!opening.photos.length && (
        <p className="empty">Upload a photo to the Media Library to use it here.</p>
      )}
    </>
  );
}
