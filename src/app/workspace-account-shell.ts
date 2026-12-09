export async function registerWorkspaceAccountShell() {
  if (
    !import.meta.env.PROD ||
    import.meta.env.VITE_HQ_ACCOUNT_SYNC !== 'true' ||
    import.meta.env.VITE_HQ_BETA === 'true' ||
    !('serviceWorker' in navigator) ||
    !document.querySelector('meta[name="hq-account-shell"]')
  )
    return;
  try {
    await navigator.serviceWorker.register('/hq-account-sw.js', {
      scope: '/',
      updateViaCache: 'none',
    });
  } catch {
    // An unavailable offline shell never blocks account startup.
  }
}
