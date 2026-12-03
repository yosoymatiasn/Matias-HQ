// @ts-check
import { createFavoritePlacementSession } from '../music-favorites.js';

export function createFavoritePlacementBridge() {
  /** @type {import('../../state/favorite-placement').FavoritePlacementRenderer | undefined} */
  let favoritePlacementRenderer;
  /** @type {import('../../state/favorite-placement').FavoritePlacementSession | undefined} */
  let favoritePlacementSession;
  function closeFavoritePlacementView() {
    favoritePlacementSession?.invalidate();
    favoritePlacementSession = undefined;
    favoritePlacementRenderer?.unmount();
  }
  /** @type {Pick<import('../../state/contracts').HqBridge, "tryFavoritePlacement" | "closeFavoritePlacementView" | "attachFavoritePlacementRenderer">} */
  const commands = {
    tryFavoritePlacement(track) {
      if (!favoritePlacementRenderer) return false;
      favoritePlacementSession = createFavoritePlacementSession(favoritePlacementRenderer, track);
      return true;
    },
    closeFavoritePlacementView,
    attachFavoritePlacementRenderer(next) {
      favoritePlacementSession?.close();
      closeFavoritePlacementView();
      favoritePlacementRenderer = next;
      return () => {
        if (favoritePlacementRenderer !== next) return;
        favoritePlacementSession?.close();
        closeFavoritePlacementView();
        favoritePlacementRenderer = undefined;
      };
    },
  };
  return commands;
}
