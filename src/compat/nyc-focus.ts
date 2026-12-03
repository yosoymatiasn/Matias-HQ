export function nycFocusSelector(host: HTMLElement) {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !host.contains(active)) return;
  if (active.tagName === 'SUMMARY') return 'summary';
  if (active instanceof HTMLAnchorElement)
    return `a[href="${CSS.escape(active.getAttribute('href')!)}"]`;
  return (
    [
      'data-nyc-filter',
      'data-nyc-range',
      'data-nyc-star',
      'data-nyc-collapse',
      'data-restore-nyc',
      'data-edit',
      'data-id',
      'data-card',
    ]
      .filter((name) => active.hasAttribute(name))
      .map((name) => `[${name}="${CSS.escape(active.getAttribute(name)!)}"]`)
      .join('') || undefined
  );
}

export function nycPageFocusSelector(main: HTMLElement) {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !main.contains(active)) return;
  const host = active.closest<HTMLElement>('[data-nyc-view]');
  if (!host)
    return active.id === 'nyc-save-link'
      ? '#nyc-save-link'
      : active.matches('[data-edit="new-nyc-category"]')
        ? '[data-edit="new-nyc-category"]'
        : undefined;
  const focus = nycFocusSelector(host);
  const scope = host.dataset.nycCategory
    ? `[data-nyc-category="${CSS.escape(host.dataset.nycCategory)}"]`
    : `[data-nyc-view="${host.dataset.nycView}"]`;
  return focus ? `${scope} ${focus}` : undefined;
}
