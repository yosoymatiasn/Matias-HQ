import { hqBeta } from '../domain/release-mode';

const url = import.meta.env.VITE_HQ_SUPABASE_URL;
const key = import.meta.env.VITE_HQ_SUPABASE_PUBLISHABLE_KEY;
const signIn = import.meta.env.VITE_HQ_SUPABASE_SIGN_IN;
const passwordSignIn = signIn === 'password';
const linkSignIn = signIn === 'link' || passwordSignIn;

export const workspaceSyncConfig =
  !hqBeta &&
  import.meta.env.HQ_SANDBOX !== true &&
  typeof url === 'string' &&
  typeof key === 'string'
    ? { url, key, linkSignIn, passwordSignIn }
    : undefined;
