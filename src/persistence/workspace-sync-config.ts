import { hqBeta } from '../domain/release-mode';

const url = import.meta.env.VITE_HQ_SUPABASE_URL;
const key = import.meta.env.VITE_HQ_SUPABASE_PUBLISHABLE_KEY;
const signIn = import.meta.env.VITE_HQ_SUPABASE_SIGN_IN;
const passwordSignIn = signIn === 'password';
const linkSignIn = signIn === 'link' || passwordSignIn;

const supportsWorkspaceSync = !hqBeta && import.meta.env.HQ_SANDBOX !== true;
export const workspaceAccountEnabled =
  supportsWorkspaceSync && import.meta.env.VITE_HQ_ACCOUNT_SYNC === 'true';

export const workspaceSyncConfig =
  supportsWorkspaceSync &&
  !workspaceAccountEnabled &&
  typeof url === 'string' &&
  typeof key === 'string'
    ? { url, key, linkSignIn, passwordSignIn }
    : undefined;
