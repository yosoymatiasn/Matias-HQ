import { useLayoutEffect, useState } from 'react';
import type { FavoritePlacementSession } from '../../state/favorite-placement';
export function FavoritePlacement({
  session,
  registerSubmit,
}: {
  session: FavoritePlacementSession;
  registerSubmit(callback: () => boolean): void;
}) {
  const [destination, setDestination] = useState(session.opening.selected);
  useLayoutEffect(() => {
    registerSubmit(() => session.commit(destination));
    return () => registerSubmit(() => false);
  }, [session, destination, registerSubmit]);
  return (
    <label>
      Add the Favorites card to
      <select
        name="favoriteDestination"
        value={destination}
        onChange={(event) => setDestination(event.currentTarget.value)}
      >
        {session.opening.choices.map((choice) => (
          <option key={choice.id} value={choice.id}>
            {choice.name}
          </option>
        ))}
      </select>
    </label>
  );
}
