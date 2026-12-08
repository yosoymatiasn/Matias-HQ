import type { LinkSnapshot } from './cards.ts';

export type LinkVisual =
  | { kind: 'photo'; src: string }
  | { kind: 'icon'; text: string }
  | { kind: 'automatic'; text: string; favicon?: string }
  | { kind: 'none' };

export const siteIconChoices = [
  ['initial', 'Use initials'],
  ['website', 'Load from website'],
  ['hidden', 'Hide icon'],
] as const;

// v1 has always accepted an explicit false. Older editor defaults omitted the field.
export function siteIconChoice(hideFavicon?: boolean) {
  return hideFavicon === true ? 'hidden' : hideFavicon === false ? 'website' : 'initial';
}
export function readSiteIconChoice(choice: string | undefined) {
  return choice === 'hidden' ? true : choice === 'website' ? false : undefined;
}

/** Pure presentation rules: persistence and URL validation remain at the source boundary. */
export function describeLink(link: LinkSnapshot) {
  const url = new URL(link.url);
  const obsidian = url.protocol === 'obsidian:';
  let visual: LinkVisual;
  if (link.image) visual = { kind: 'photo', src: link.image };
  else if (link.visual?.icon) visual = { kind: 'icon', text: link.visual.icon };
  else if (link.visual?.hideFavicon) visual = { kind: 'none' };
  else
    visual = {
      kind: 'automatic',
      text: Array.from(link.name.trim())[0]?.toUpperCase() || '↗',
      favicon:
        link.visual?.hideFavicon === false && ['http:', 'https:'].includes(url.protocol)
          ? new URL('/favicon.ico', url.origin).href
          : undefined,
    };
  return { visual, external: !obsidian, subtitle: obsidian ? 'Obsidian' : url.hostname };
}

export function safeURL(value: unknown) {
  try {
    return ['http:', 'https:'].includes(new URL(value as string).protocol);
  } catch {
    return false;
  }
}
