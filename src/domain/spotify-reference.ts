export const spotifyReferencePattern = /^spotify:(track|album|playlist):([a-zA-Z0-9]{22})$/;

export function spotifyReference(value: unknown) {
  if (typeof value !== 'string') return;
  const input = value.trim();
  if (spotifyReferencePattern.test(input)) return input;
  try {
    const url = new URL(input);
    if (url.origin !== 'https://open.spotify.com' || url.username || url.password) return;
    const path = url.pathname.replace(/^\/user\/[^/]+\/(?=playlist\/)/, '/');
    const match = path.match(
      /^\/(?:intl-[a-z-]+\/)?(track|album|playlist)\/([a-zA-Z0-9]{22})\/?$/i,
    );
    if (match) return `spotify:${match[1].toLowerCase()}:${match[2]}`;
  } catch {}
}
export const spotifyBackgroundPlaylists = [
  { title: 'Jazz for Study', uri: 'spotify:playlist:37i9dQZF1DX3SiCzCxMDOH' },
  { title: 'Peaceful Piano', uri: 'spotify:playlist:37i9dQZF1DX4sWSpwq3LiO' },
  { title: 'Deep Focus', uri: 'spotify:playlist:37i9dQZF1DWZeKCadgRdKQ' },
] as const;

export function spotifyBackgroundPreset(value: unknown) {
  const reference = spotifyReference(value);
  return spotifyBackgroundPlaylists.find(({ uri }) => uri === reference);
}

export function spotifyLink(reference?: string | null) {
  const match = spotifyReferencePattern.exec(reference ?? '');
  return match ? `https://open.spotify.com/${match[1]}/${match[2]}` : '';
}
