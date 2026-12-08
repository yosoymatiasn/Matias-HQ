export const helpLandingRoute = '#help/getting-started';

export const helpTopics = {
  'getting-started': 'Getting started',
  'focus-history': 'Focus & History',
  'areas-cards': 'Areas & cards',
  backups: 'Backups',
  music: 'Music',
} as const;

export type HelpTopic = keyof typeof helpTopics;

export function helpTopicFromHash(hash: string): HelpTopic | undefined {
  if (hash === '#help') return 'getting-started';
  if (!hash.startsWith('#help/')) return undefined;
  const slug = hash.slice('#help/'.length);
  return Object.hasOwn(helpTopics, slug) ? (slug as HelpTopic) : 'getting-started';
}
