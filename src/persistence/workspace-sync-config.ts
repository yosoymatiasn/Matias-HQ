const url = import.meta.env.VITE_HQ_SUPABASE_URL;
const key = import.meta.env.VITE_HQ_SUPABASE_PUBLISHABLE_KEY;
const linkSignIn = import.meta.env.VITE_HQ_SUPABASE_SIGN_IN === 'link';

export const workspaceSyncConfig =
  import.meta.env.HQ_SANDBOX !== true && typeof url === 'string' && typeof key === 'string'
    ? { url, key, linkSignIn }
    : undefined;
