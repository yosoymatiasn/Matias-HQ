export const helpLandingRoute = '#help/getting-started';
export const backupsHelpRoute = '#help/backups';
export const feedbackHelpRoute = '#help/feedback';

export const helpTopics = {
  'getting-started': 'Getting started',
  'areas-cards': 'Areas & cards',
  'card-reference': 'Card reference',
  'focus-history': 'Focus & History',
  workflows: 'Example workflows',
  'places-people': 'Places & people',
  music: 'Music',
  backups: 'Backups',
  feedback: 'Give feedback',
} as const;

export type HelpTopic = keyof typeof helpTopics;

export function helpTopicFromHash(hash: string): HelpTopic | undefined {
  if (hash === '#help') return 'getting-started';
  if (!hash.startsWith('#help/')) return undefined;
  const slug = hash.slice('#help/'.length);
  return Object.hasOwn(helpTopics, slug) ? (slug as HelpTopic) : 'getting-started';
}
