import type { WorkspaceV1, WorkspaceCardV1 } from './workspace-v1';

// Preserve legacy acceptance and exception behavior; these helpers do not normalize data.
export const maxHqPreviewChars = 2_500_000;
export const hqPreviewPattern = /^data:image\/jpeg;base64,[a-z0-9+/]+=*$/i;
export function hqCardOwners(data: WorkspaceV1) {
  return [
    data.profile,
    data.pinboard,
    data.dashboard,
    data.daily,
    ...data.areas,
    ...data.areas.flatMap((area) => area.people ?? []),
  ].filter(Boolean) as { cards?: WorkspaceCardV1[] }[];
}
export function validHqMedia(media: unknown) {
  return (
    media === undefined ||
    (Array.isArray(media) &&
      media.every(
        (photo) =>
          photo &&
          typeof photo.id === 'string' &&
          photo.id &&
          typeof photo.title === 'string' &&
          typeof photo.image === 'string' &&
          hqPreviewPattern.test(photo.image),
      ) &&
      new Set(media.map((photo) => photo.id)).size === media.length)
  );
}
export function validHqMediaReferences(data: WorkspaceV1) {
  const ids = new Set((data.media ?? []).map((photo) => photo.id));
  const avatar = data.profile?.avatar as { mediaId?: string } | undefined;
  if (avatar?.mediaId && !ids.has(avatar.mediaId)) return false;
  if (!hqLinkVisuals(data).every((visual) => !visual?.mediaId || ids.has(visual.mediaId)))
    return false;
  return hqCardOwners(data).every(
    (owner) =>
      owner.cards?.every(
        (card) =>
          card.type !== 'photos' ||
          card.items!.every((item) => item.mediaId === undefined || ids.has(item.mediaId)),
      ) ?? true,
  );
}
export function hqPhotoPreviewChars(data: WorkspaceV1) {
  return (data.media ?? []).reduce((total, photo) => total + photo.image.length, 0);
}
export function hqLinkVisuals(data: WorkspaceV1) {
  const cards = hqCardOwners(data)
    .flatMap((owner) => owner.cards ?? [])
    .filter((card) => card.type === 'links');
  return [
    ...(data.nyc ?? []),
    ...(data.nycArchive ?? []),
    ...(data.nycCategories ?? []),
    ...data.areas.flatMap((area) => area.links),
    ...cards.flatMap((card) => [card, ...(card.items ?? [])]),
  ].map((entry) => entry.visual);
}
