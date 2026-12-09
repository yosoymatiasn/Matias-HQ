import { appEntryPath, currentRoute, replaceRoute } from '../app/navigation';
import { sandboxPreview } from './sandbox.js';
export const spotifyConnectionKey = 'personal-hq-spotify-connection-v1';
export const spotifyRequestKey = 'personal-hq-spotify-request-v1';
export const spotifyClientIdPattern = /^[a-f0-9]{32}$/i;
export const spotifyScopes =
  'streaming user-read-email user-read-private user-modify-playback-state';
export let spotifyConnection;
export let spotifyRefresh;
export function putSpotifyConnection(connection) {
  spotifyConnection = connection;
  try {
    localStorage.setItem(spotifyConnectionKey, JSON.stringify(connection));
  } catch {
    return false;
  }
  return true;
}
export function spotifyRedirectUri() {
  return location.origin + appEntryPath();
}
export function supportsSpotifySignIn() {
  return (
    !sandboxPreview &&
    (location.protocol === 'https:' ||
      (location.protocol === 'http:' && ['127.0.0.1', '[::1]'].includes(location.hostname)))
  );
}
export function spotifyBase64Url(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
export async function beginSpotifySignIn(clientId, selection) {
  if (!supportsSpotifySignIn()) throw Error('Open HQ on HTTPS or 127.0.0.1 to connect Spotify.');
  const verifier = spotifyBase64Url(crypto.getRandomValues(new Uint8Array(48)));
  const state = spotifyBase64Url(crypto.getRandomValues(new Uint8Array(24)));
  const redirectUri = spotifyRedirectUri();
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  sessionStorage.setItem(
    spotifyRequestKey,
    JSON.stringify({
      clientId,
      verifier,
      state,
      redirectUri,
      route: currentRoute(),
      started: Date.now(),
      selection,
    }),
  );
  const query = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    scope: spotifyScopes,
    code_challenge_method: 'S256',
    code_challenge: spotifyBase64Url(new Uint8Array(hash)),
    state,
  });
  location.assign('https://accounts.spotify.com/authorize?' + query);
}
export async function spotifyTokenRequest(params) {
  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    body: new URLSearchParams(params),
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) {
    const error = Error(
      data.error === 'invalid_grant'
        ? 'Reconnect Spotify in Music settings.'
        : 'Spotify sign-in failed. Try again.',
    );
    error.invalidGrant = data.error === 'invalid_grant';
    throw error;
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + Number(data.expires_in) * 1000,
  };
}
export async function completeSpotifySignIn() {
  const url = new URL(location.href);
  const { searchParams } = url;
  const code = searchParams.get('code');
  const error = searchParams.get('error');
  if (!code && !error) return;
  const returnedState = searchParams.get('state');
  let request;
  try {
    request = JSON.parse(sessionStorage.getItem(spotifyRequestKey));
    sessionStorage.removeItem(spotifyRequestKey);
  } catch {}
  for (const name of ['code', 'state', 'error', 'error_description']) searchParams.delete(name);
  const matching =
    request &&
    returnedState &&
    returnedState === request.state &&
    Date.now() - request.started < 15 * 60_000 &&
    request.redirectUri === spotifyRedirectUri();
  history.replaceState(history.state, '', url);
  if (matching && request.route?.startsWith('#')) replaceRoute(request.route);
  if (!matching) throw Error('Spotify sign-in expired. Start again from Music settings.');
  if (error)
    return {
      message: 'Spotify connection canceled.',
      selection: request.selection,
    };
  const tokens = await spotifyTokenRequest({
    grant_type: 'authorization_code',
    client_id: request.clientId,
    code,
    redirect_uri: request.redirectUri,
    code_verifier: request.verifier,
  });
  const saved = putSpotifyConnection({
    clientId: request.clientId,
    ...tokens,
  });
  return {
    selection: request.selection,
    message: saved
      ? 'Spotify connected.'
      : 'Spotify connected for this page. This browser could not save the connection.',
  };
}
export function spotifyAccessToken() {
  const connection = spotifyConnection;
  if (!connection?.refreshToken)
    return Promise.reject(Error('Connect your Spotify Premium account first.'));
  if (connection.expiresAt > Date.now() + 60_000) return Promise.resolve(connection.accessToken);
  if (spotifyRefresh?.connection === connection) return spotifyRefresh.token;
  const token = spotifyTokenRequest({
    grant_type: 'refresh_token',
    client_id: connection.clientId,
    refresh_token: connection.refreshToken,
  })
    .then((next) => {
      if (spotifyConnection !== connection) throw Error('Spotify connection changed.');
      putSpotifyConnection({
        ...connection,
        ...next,
        refreshToken: next.refreshToken ?? connection.refreshToken,
      });
      return next.accessToken;
    })
    .catch((error) => {
      if (error.invalidGrant && spotifyConnection === connection)
        putSpotifyConnection({
          clientId: connection.clientId,
        });
      throw error;
    })
    .finally(() => {
      if (spotifyRefresh?.token === token) spotifyRefresh = undefined;
    });
  spotifyRefresh = {
    connection,
    token,
  };
  return token;
}
let initialized = false;
export function initializeSpotifyAuthModule() {
  if (initialized) return;
  initialized = true;
  try {
    spotifyConnection = JSON.parse(localStorage.getItem(spotifyConnectionKey));
  } catch {}
}
