import { appEntryPath } from './navigation';
const callbackParameter = 'hq-sync-auth';

function verifierKey(scope: string) {
  return 'personal-hq-sync-email-link:' + scope;
}

function base64Url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export async function beginWorkspaceEmailLink(scope: string) {
  const verifier = base64Url(crypto.getRandomValues(new Uint8Array(48)));
  const proof = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const redirect = new URL(appEntryPath(), location.origin);
  redirect.searchParams.set(callbackParameter, '1');
  // A mail client may open the link in a new tab of this browser.
  localStorage.setItem(verifierKey(scope), verifier);
  return { redirect: redirect.href, challenge: base64Url(new Uint8Array(proof)) };
}

export function readWorkspaceEmailReturn(scope: string) {
  const url = new URL(location.href);
  const params = url.searchParams;
  if (params.get(callbackParameter) !== '1') return undefined;
  const code = params.get('code');
  for (const field of [callbackParameter, 'code', 'error', 'error_code', 'error_description'])
    params.delete(field);
  history.replaceState(history.state, '', url);
  const key = verifierKey(scope);
  const verifier = localStorage.getItem(key);
  localStorage.removeItem(key);
  if (code && verifier) return { code, verifier };
  return { message: 'Start sign-in in this browser, then open the latest link from your email.' };
}
