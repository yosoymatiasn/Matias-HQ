import type { LinkSnapshot } from './cards.ts';

export type LinkVisual =
  | { kind: 'photo'; src: string }
  | { kind: 'icon'; text: string }
  | { kind: 'automatic'; text: string; favicon?: string }
  | { kind: 'none' };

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
      favicon: ['http:', 'https:'].includes(url.protocol)
        ? new URL('/favicon.ico', url.origin).href
        : undefined,
    };
  return { visual, external: !obsidian, subtitle: obsidian ? 'Obsidian' : url.hostname };
}
