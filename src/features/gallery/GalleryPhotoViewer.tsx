import type { GalleryDialogOpening } from '../../state/gallery-dialog';
export function PhotoOriginalLink({ url }: { url: string }) {
  return url ? (
    <a className="text-button" href={url} target="_blank" rel="noopener noreferrer">
      Open original ↗
    </a>
  ) : null;
}
export function GalleryPhotoViewer({
  opening,
}: {
  opening: Extract<GalleryDialogOpening, { kind: 'view' }>;
}) {
  return (
    <>
      <img className="gallery-photo-preview" src={opening.preview} alt={opening.name} />
      {opening.detail && <p className="gallery-photo-note">{opening.detail}</p>}
      {opening.url && (
        <div className="gallery-photo-original">
          <PhotoOriginalLink url={opening.url} />
        </div>
      )}
    </>
  );
}
