import type { HqBridge } from '../../state/contracts';

/** Only the commands and projections consumed by this feature and its children. */
export type MusicServices = Pick<
  HqBridge,
  | 'cancelMusicSeek'
  | 'changeMusicAutoplay'
  | 'commitMusicSeek'
  | 'getMusicFavorites'
  | 'musicFavoriteAction'
  | 'previewMusicSeek'
  | 'runMusicDockAction'
  | 'subscribe'
>;
