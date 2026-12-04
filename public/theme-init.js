// Intentional pre-paint bootstrap; the full runtime loads as ES modules.
(() => {
  let palette = 'forest',
    mode = 'light';
  try {
    const raw = localStorage.getItem('personal-hq-theme');
    if (raw === 'light' || raw === 'dark') mode = raw;
    else {
      const saved = JSON.parse(raw);
      if (['cafe', 'forest', 'harbor', 'orbit', 'dusk', 'graphite'].includes(saved?.palette))
        palette = saved.palette;
      if (saved?.mode === 'dark') mode = 'dark';
    }
  } catch {}
  document.documentElement.dataset.palette = palette;
  document.documentElement.dataset.theme = mode;
  if (
    window.top === window &&
    (navigator.standalone || matchMedia('(display-mode: standalone)').matches)
  )
    document.documentElement.dataset.standalone = '';
})();
