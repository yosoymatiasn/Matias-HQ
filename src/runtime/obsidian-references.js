import { linkKey, safeURL, uid } from './app.js';
import { makePortalCard, portalCardItems } from './portal-cards.js';
export const defaultObsidianSettings = {
  vault: 'Notes',
  dailyFolder: '02 Daily/Daily notes',
};
export const obsidianReferenceCards = [
  {
    area: 'morning',
    title: 'Planning notes',
    links: [
      ['Life Hub', 'Life Hub.md'],
      ['Weekly planning', 'ChatGPT/10 Areas/Calendar and weekly planning.md'],
    ],
  },
  {
    area: 'acting',
    tab: 'resources',
    title: 'Craft notes',
    links: [
      ['Acting Hub', '05 Hubs/Acting Hub.md'],
      ['Acting training', '30 Reference/Acting/Acting training.md'],
      ['Uta Hagen’s Six Steps', '30 Reference/Acting/Uta Hagen\'s "The Six Steps".md'],
      ['Monologues & scenes', '30 Reference/Acting/Monologues & scenes/Monologues & scenes.md'],
      ['Acting networking', '30 Reference/Acting/acting networking.md'],
    ],
  },
  {
    area: 'acting',
    tab: 'materials',
    title: 'Materials notes',
    links: [
      ['Headshot photography', '30 Reference/Acting/Headshot photography.md'],
      ['Wardrobe sizes for acting', '30 Reference/Acting/Acting - sizes & info.md'],
      ['Reel notes', '30 Reference/for reel.md'],
    ],
  },
  {
    area: 'spanish',
    title: 'Para practicar',
    links: [
      ['Spanish Reactivation', '10 Current/Spanish Reactivation.md'],
      [
        'Después de escalar en Brooklyn',
        '30 Reference/Spanish/Despue\u0301s de escalar en Brooklyn.md',
      ],
      [
        'Espresso martini después del catering',
        '30 Reference/Spanish/Espresso martini despue\u0301s del catering.md',
      ],
      ['Vocabulario de escalada', '30 Reference/Spanish/Climbing - spanish reference.md'],
      ['Vocabulario de café', '30 Reference/Spanish/espresso - spanish reference.md'],
    ],
  },
  {
    area: 'health',
    title: 'Climbing & cooking',
    links: [
      ['Tall and Small Sends', '10 Current/Tall and Small Sends.md'],
      ['Return-to-climbing notes', '30 Reference/Climbing/Routines/return to climbing.md'],
      ['Recipe index', '30 Reference/Food & drink/00 Recipes.md'],
    ],
  },
  {
    area: 'finances',
    title: 'Budget & tax notes',
    links: [
      ['Budget audit · July 2026', '30 Reference/Finance/Finances 2026 audit — 2026-07-31.md'],
      ['2025 tax notes', '30 Reference/Finance/Taxes/53.06 2025 taxes.md'],
    ],
  },
  {
    area: 'learning',
    title: 'Reading & discovery',
    links: [
      ['Books', '30 Reference/Lists/Books.md'],
      ['Word Power Made Easy', '30 Reference/Vocab/word power made easy.md'],
      ['Cool websites', '30 Reference/Bookmarks/cool websites.md'],
      ['The Evolution of Trust', 'https://ncase.me/trust/'],
    ],
  },
  {
    area: 'relationships',
    title: 'Things to do together',
    links: [
      ['NYC social bookmarks', '30 Reference/Bookmarks/NYC social bookmarks.md'],
      ['NYC volunteering bookmarks', '30 Reference/Bookmarks/NYC volunteering bookmarks.md'],
    ],
  },
  {
    area: 'evening',
    title: 'Reflection notes',
    links: [
      ['Current focus', '10 Current/00 Current focus.md'],
      ['Quotes worth revisiting', '30 Reference/Lists/Content that moved me/Quotes.md'],
    ],
  },
];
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
export function addObsidianReferences(data) {
  if (data.obsidianReferencesAdded === true) return;
  const vault = data.preferences.obsidian?.vault ?? defaultObsidianSettings.vault;
  for (const { area: areaId, tab, title, links } of obsidianReferenceCards) {
    const area = data.areas.find((item) => item.id === areaId);
    if (!area) continue;
    const existing = area.cards
      .filter((card) => card.type === 'links')
      .flatMap((card) => portalCardItems(area, card));
    const additions = links
      .map(([name, path]) => ({
        name,
        url: safeURL(path) ? path : obsidianNoteURL(path, vault),
      }))
      .filter((link) => !existing.some((item) => linkKey(item.url) === linkKey(link.url)));
    if (!additions.length) continue;
    const card = makePortalCard(
      'links',
      title,
      additions.map((link) => ({
        id: uid(),
        ...link,
      })),
    );
    if (area.tabs?.some((item) => item.id === tab)) card.tabId = tab;
    area.cards.push(card);
  }
  data.obsidianReferencesAdded = true;
}
let initialized = false;
export function initializeObsidianReferencesModule() {
  if (initialized) return;
  initialized = true;
}
