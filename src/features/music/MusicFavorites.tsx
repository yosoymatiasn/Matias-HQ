import { useCallback, useSyncExternalStore } from 'react';
import type { HqBridge } from '../../state/contracts';
import type { MusicFavoritesTarget } from '../../state/music-favorites';
export function MusicFavorites({
  bridge,
  target,
}: {
  bridge: HqBridge;
  target: MusicFavoritesTarget;
}) {
  const read = useCallback(() => bridge.getMusicFavorites(target), [bridge, target]);
  const data = useSyncExternalStore(bridge.subscribe, read);
  if (!data) return null;
  if (!data.items.length)
    return <p className="empty">Save a track from the Spotify player to keep it here.</p>;
  return (
    <ul className="music-favorite-list">
      {data.items.map((track) => (
        <li key={track.id}>
          <button
            type="button"
            className="music-favorite-track"
            data-play-music={track.id}
            data-music-label={track.title}
            data-react-favorite-action=""
            aria-label={`Play ${track.title}${track.artist ? ` by ${track.artist}` : ''}`}
            onClick={() => bridge.musicFavoriteAction(target, track.id, 'play')}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="m9 5 11 7-11 7z" />
            </svg>
            <span>
              <strong>{track.title}</strong>
              {track.artist ? <small>{track.artist}</small> : null}
            </span>
          </button>
          <button
            type="button"
            className="portal-icon-button row-remove music-favorite-remove"
            data-remove-music-favorite={track.id}
            data-favorite-area={target.ownerId}
            data-favorite-card={target.cardId}
            data-react-favorite-action=""
            aria-label={`Remove ${track.title} from Favorites`}
            title="Remove from Favorites"
            onClick={(event) =>
              bridge.musicFavoriteAction(target, track.id, 'remove', event.detail === 0)
            }
          />
        </li>
      ))}
    </ul>
  );
}
