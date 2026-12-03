// DOM drafts are copied only across renderer replacement, never into a second workspace.
export function captureHistoryLogDraft(host: HTMLElement) {
  return [
    ...host.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
      'input:not([type="checkbox"]),textarea,select',
    ),
  ].map((field) => ({
    selector: field.name
      ? `[name="${CSS.escape(field.name)}"]`
      : field.hasAttribute('data-history-note')
        ? '[data-history-note]'
        : `[data-history-input="${CSS.escape(field.dataset.historyInput!)}"]`,
    value: field.value,
    start:
      field instanceof HTMLTextAreaElement ||
      (field instanceof HTMLInputElement && field.type === 'text')
        ? field.selectionStart
        : null,
    end:
      field instanceof HTMLTextAreaElement ||
      (field instanceof HTMLInputElement && field.type === 'text')
        ? field.selectionEnd
        : null,
  }));
}
export function restoreHistoryLogDraft(
  host: HTMLElement,
  draft: ReturnType<typeof captureHistoryLogDraft>,
) {
  for (const item of draft) {
    const field = host.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
      item.selector,
    );
    if (!field) continue;
    field.value = item.value;
    if (item.start !== null && item.end !== null && !(field instanceof HTMLSelectElement))
      field.setSelectionRange(item.start, item.end);
  }
  const type = host.querySelector<HTMLSelectElement>('[name="metricType"]');
  const unit = host.querySelector<HTMLElement>('[data-history-unit]');
  if (type && unit) unit.hidden = type.value !== 'number';
}
