import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type {
  GalleryDialogHosts,
  GalleryDialogOpening,
  GalleryDialogSession,
} from '../../state/gallery-dialog';
import { PhotoPreview, PhotoPosition } from './PhotoCrop';
import { PhotoOriginalLink } from './GalleryPhotoViewer';
export function GalleryPhotoEditor({
  opening,
  hosts,
  session,
  registerSubmit,
}: {
  opening: Extract<GalleryDialogOpening, { kind: 'edit' }>;
  hosts: GalleryDialogHosts;
  session: GalleryDialogSession;
  registerSubmit(callback: () => boolean): void;
}) {
  const { initial, frame } = opening;
  const title = useRef<HTMLInputElement>(null),
    url = useRef<HTMLInputElement>(null),
    detail = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null),
    picker = useRef<HTMLSelectElement>(null),
    position = useRef<HTMLSelectElement>(null);
  const request = useRef(0),
    pending = useRef(false);
  const [preview, setPreview] = useState(initial.preview),
    [mediaId, setMediaId] = useState(initial.mediaId);
  const [crop, setCrop] = useState({ ...initial.crop }),
    [status, setStatus] = useState('');
  useLayoutEffect(
    () => () => {
      request.current++;
    },
    [],
  );
  useLayoutEffect(() => {
    registerSubmit(() => {
      if (pending.current) return false;
      const result = session.commit({
        title: title.current!.value,
        url: url.current!.value,
        detail: detail.current!.value,
        preview,
        mediaId,
        moveToPhotoId: position.current?.value,
        crop,
      });
      if (result.error) setStatus(result.error);
      return result.ok;
    });
    return () => registerSubmit(() => false);
  }, [registerSubmit, session, preview, mediaId, crop]);
  async function upload(selected: File | undefined) {
    if (!selected) return;
    const current = ++request.current;
    pending.current = true;
    setStatus('Preparing photo…');
    try {
      const result = await session.prepare(selected);
      if (current !== request.current || result === undefined) return;
      setPreview(result);
      setMediaId(undefined);
      if (picker.current) picker.current.value = '';
      setStatus('Photo ready.');
    } catch (error) {
      if (current === request.current) {
        if (file.current) file.current.value = '';
        setStatus((error instanceof Error && error.message) || 'Could not read this image.');
      }
    } finally {
      if (current === request.current) pending.current = false;
    }
  }
  return (
    <>
      <PhotoPreview preview={preview} frame={frame} crop={crop} onChange={setCrop} />
      <label>
        {initial.preview ? 'Replace photo' : 'Photo'}
        <input
          ref={file}
          type="file"
          accept="image/*"
          name="previewFile"
          onChange={(event) => void upload(event.currentTarget.files?.[0])}
        />
      </label>
      {opening.media.length > 0 && (
        <label>
          Choose from Media Library
          <select
            ref={picker}
            name="mediaPhoto"
            defaultValue={initial.mediaId ?? ''}
            onChange={(event) => {
              request.current++;
              pending.current = false;
              const photo = session.media(event.currentTarget.value);
              setMediaId(photo?.id);
              setPreview(photo?.image ?? '');
              file.current!.value = '';
              setStatus(photo ? 'Saved photo selected.' : '');
            }}
          >
            <option value="">Choose a saved photo</option>
            {opening.media.map((photo) => (
              <option key={photo.value} value={photo.value}>
                {photo.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="quiet-message" data-preview-status="" role="status">
        {status}
      </p>
      {initial.preview && (
        <button
          type="button"
          className="text-button"
          data-clear-preview=""
          onClick={() => {
            request.current++;
            pending.current = false;
            setPreview('');
            setMediaId(undefined);
            if (picker.current) picker.current.value = '';
            setStatus('Preview removed.');
          }}
        >
          Remove preview
        </button>
      )}
      <label>
        Link to the original
        <input ref={url} type="url" name="itemURL" defaultValue={initial.url} maxLength={500} />
      </label>
      <PhotoOriginalLink url={opening.originalURL} />
      <PhotoPosition
        crop={crop}
        onChange={setCrop}
        hidden={!preview || frame.shape === 'original'}
      />
      <label>
        {opening.label === 'headshot' ? 'Look or use' : 'Caption'}
        <input
          ref={title}
          type="text"
          name="itemTitle"
          defaultValue={initial.title}
          maxLength={500}
        />
      </label>
      <label>
        Note
        <textarea ref={detail} name="itemDetail" defaultValue={initial.detail} maxLength={800} />
      </label>
      {opening.positions.length > 0 && (
        <label>
          Position in gallery
          <select ref={position} name="photoOrder" defaultValue={opening.currentPhotoId}>
            {opening.positions.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      {opening.editing &&
        createPortal(
          <button
            type="button"
            className="text-button item-remove-action"
            data-remove-gallery-photo=""
            onClick={(event) => session.remove(event.detail === 0)}
          >
            Remove photo
          </button>,
          hosts.secondary,
        )}
    </>
  );
}
