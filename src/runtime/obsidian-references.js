import { safeURL } from './app.js';
export const defaultObsidianSettings = {
  vault: 'Notes',
  dailyFolder: '02 Daily/Daily notes',
};
export function obsidianNoteURL(path, vault) {
  return `obsidian://open?vault=${encodeURIComponent(vault)}&file=${encodeURIComponent(path)}`;
}
export function safePortalLink(value) {
  if (safeURL(value)) return true;
  try {
    const url = new URL(value);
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
    return (
      keys.length === 2 &&
      Boolean(vault?.trim() && file?.trim()) &&
      !file.includes('\\') &&
      file.split('/').every((part) => part && part !== '.' && part !== '..')
    );
  } catch {
    return false;
  }
}
