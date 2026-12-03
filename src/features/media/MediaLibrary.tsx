import { useLayoutEffect, useRef, useState } from 'react';
import type { MediaLibrarySession } from '../../state/media-library';
export function MediaLibrary({ session }: { session: MediaLibrarySession }) {
  const mounted = useRef(true);
  const file = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false),
    [status, setStatus] = useState('');
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function upload(selected: File | undefined) {
    if (!selected) return;
    setPending(true);
    const result = await session.upload(selected);
    if (!mounted.current) return;
    if (result?.error) {
      setStatus(result.error);
      file.current!.value = '';
    }
    setPending(false);
  }
  return (
    <>
      <label>
        Upload photo
        <input
          ref={file}
          type="file"
          accept="image/*"
          data-media-upload=""
          disabled={pending}
          onChange={(event) => void upload(event.currentTarget.files?.[0])}
        />
      </label>
      <p className="quiet-message" role="status" data-media-status="">
        {status}
      </p>
      {session.photos.length ? (
        <div className="media-library-grid">
          {session.photos.map((photo) => (
            <figure key={photo.id}>
              <img src={photo.image} alt={photo.title} loading="lazy" />
              <figcaption>
                {photo.title}{' '}
                {photo.inUse ? (
                  <small>In use</small>
                ) : (
                  <button
                    type="button"
                    className="text-button nyc-delete"
                    data-media-remove={photo.id}
                    onClick={() => void session.remove(photo.id)}
                  >
                    Remove
                  </button>
                )}
              </figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <p className="empty">No photos yet.</p>
      )}
    </>
  );
}
