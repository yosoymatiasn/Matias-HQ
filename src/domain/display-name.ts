export const displayNameLimit = 60;

export function normalizeDisplayName(value: unknown): string {
  const name = typeof value === 'string' ? value.replace(/\r\n?|\n/g, ' ').trim() : '';
  return name.length <= displayNameLimit ? name : '';
}

export function sidebarHomeLabel(value: unknown): string {
  const name = normalizeDisplayName(value);
  return name ? name + ' HQ' : 'Personal HQ';
}
