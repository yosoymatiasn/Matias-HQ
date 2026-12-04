const url = import.meta.env.VITE_HQ_SUPABASE_URL;
const key = import.meta.env.VITE_HQ_SUPABASE_PUBLISHABLE_KEY;

export const workspaceSyncConfig =
  import.meta.env.HQ_SANDBOX !== true && typeof url === 'string' && typeof key === 'string'
    ? { url, key }
    : undefined;
