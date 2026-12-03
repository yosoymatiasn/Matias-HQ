import type { HqBridge } from '../../state/contracts';

/** Only the commands and projections consumed by this feature and its children. */
export type GalleryServices = Pick<HqBridge, 'getGalleryCard' | 'openGalleryItem' | 'subscribe'>;
