import { safeURL } from './links';
export const defaultObsidianSettings = {
  vault: 'Notes',
  dailyFolder: '02 Daily/Daily notes',
};
export function obsidianNoteURL(path: string, vault: string) {
  return `obsidian://open?vault=${encodeURIComponent(vault)}&file=${encodeURIComponent(path)}`;
}
export function safePortalLink(value: unknown) {
  if (safeURL(value)) return true;
  try {
    const url = new URL(value as string);
    if (
      url.protocol !== 'obsidian:' ||
      url.host !== 'open' ||
      url.username ||
      url.password ||
      (url.pathname !== '' && url.pathname !== '/') ||
      url.hash
    )
      return false;
    const keys = [...url.searchParams.keys()];
    const vault = url.searchParams.get('vault');
    const file = url.searchParams.get('file');
    return Boolean(
      keys.length === 2 &&
      vault?.trim() &&
      file?.trim() &&
      !file.includes('\\') &&
      file.split('/').every((part) => part && part !== '.' && part !== '..'),
    );
  } catch {
    return false;
  }
}
