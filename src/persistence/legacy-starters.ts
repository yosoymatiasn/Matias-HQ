import type { WorkspaceV1 } from './workspace-v1';
import { uid } from '../runtime/app.js';

// Historical content migrations only; new workspaces deliberately start empty.
export const portalStarters: Record<
  string,
  { routine: string[]; tasks: string[]; links: [string, string][]; notes: string }
> = {
  morning: {
    routine: ['Open the daily note and look at today’s calendar'],
    tasks: ['Pick a short reading or one puzzle for tomorrow morning'],
    links: [
      ['Google Calendar', 'https://calendar.google.com/'],
      ['Obsidian Daily Notes', 'https://help.obsidian.md/plugins/daily-notes'],
    ],
    notes:
      'On an early call or catering day: mate, check the calendar, pick one priority. Keep games for when there’s time.',
  },
  acting: {
    routine: ['Read one page aloud with a clear intention'],
    tasks: [
      'Record a short baseline for “To be, or not to be”',
      'Choose one headshot per casting profile and check that the résumé matches',
      'Pick one scene to bring to the next coaching session',
    ],
    links: [
      ['SAG-AFTRA Production Center', 'https://www.sagaftra.org/production-center'],
      ['SAG-AFTRA Foundation', 'https://sagaftra.foundation/'],
      [
        'Hamlet · Folger Shakespeare',
        'https://www.folger.edu/explore/shakespeares-works/hamlet/read/3/1/',
      ],
    ],
    notes:
      'Scene work: “guy on a bench enjoying the evening.” Give yourself something physical to do, let your attention go outward, and keep the voice alive.',
  },
  spanish: {
    routine: ['Contá en voz alta algo que te pasó hoy, usando el voseo'],
    tasks: [
      'Grabá un audio de un minuto sin guion',
      'Practicá “sonrisa” y “en realidad” en frases completas',
      'Leé una página de Borges y contala con tus palabras',
    ],
    links: [
      ['Cenital', 'https://cenital.com/'],
      ['Radio Nacional Argentina', 'https://www.radionacional.com.ar/'],
      ['Radio Ambulante', 'https://radioambulante.org/'],
    ],
    notes:
      'Escuchá un minuto, cerrá el audio y contá qué entendiste. Si te trabás, buscá otra manera de decirlo y seguí.',
  },
  health: {
    routine: ['Make time for a walk or a few minutes of mobility'],
    tasks: [
      'Pick the next Gowanus climbing session and one technique focus',
      'Choose two easy meals to cook on work days',
    ],
    links: [
      ['Movement Gowanus', 'https://movementgyms.com/gowanus/'],
      ['Prospect Park', 'https://www.prospectpark.org/'],
    ],
    notes:
      'For a climbing session, choose one focus: quiet feet, body position, or committing to the move. Write one useful cue in Obsidian afterward.',
  },
  finances: {
    routine: ['Capture any catering shift or payment that needs a follow-up'],
    tasks: [
      'Review the next two weeks of bills alongside expected shift income',
      'Reconcile the last week of spending in the budget sheet',
      'Check for any outstanding catering or production payments',
    ],
    links: [
      ['Google Sheets', 'https://sheets.google.com/'],
      ['Google Calendar', 'https://calendar.google.com/'],
      ['IRS Online Account', 'https://www.irs.gov/payments/online-account-for-individuals'],
      ['NY Tax Online Services', 'https://www.tax.ny.gov/online/'],
    ],
    notes:
      'Weekly review: confirmed shifts, money expected in, payments due, then what’s available to spend. Keep amounts in the budget sheet.',
  },
  learning: {
    routine: ['Read a few pages and jot down one question if it sticks'],
    tasks: [
      'Put one book on hold through Brooklyn Public Library',
      'Pick a history question and give it one focused reading session',
    ],
    links: [
      ['Libby', 'https://libbyapp.com/'],
      ['Brooklyn Public Library', 'https://www.bklynlibrary.org/'],
      ['NYT Sudoku', 'https://www.nytimes.com/puzzles/sudoku'],
    ],
    notes:
      'Possible threads: Borges, Shakespeare, or a stretch of history. Keep one book in progress and save the rest for later.',
  },
  relationships: {
    routine: ['Make space for a quick check-in with someone on your mind'],
    tasks: [
      'Send a voice note to family in Argentina',
      'Invite a friend to climb or take a Prospect Park walk',
    ],
    links: [
      ['WhatsApp Web', 'https://web.whatsapp.com/'],
      ['Brooklyn Botanic Garden', 'https://www.bbg.org/'],
      ['Prospect Park events', 'https://www.prospectpark.org/events/'],
    ],
    notes:
      'An easy invite: name the activity and offer a day. A climb, coffee, or a park loop is plenty.',
  },
  evening: {
    routine: ['Write one win in Obsidian'],
    tasks: ['Pick a wind-down cue that works after late catering shifts'],
    links: [
      ['Google Calendar', 'https://calendar.google.com/'],
      ['Obsidian Daily Notes', 'https://help.obsidian.md/plugins/daily-notes'],
    ],
    notes:
      'Late shift version: check tomorrow’s first commitment, write one win, and get ready for bed.',
  },
};
export function linkKey(url: string) {
  const normalized = new URL(url);
  return (
    normalized.hostname.replace(/^www\./, '') +
    normalized.pathname.replace(/\/$/, '') +
    normalized.search
  );
}
export function addPortalStarters(data: WorkspaceV1) {
  for (const area of data.areas) {
    const starter = Object.hasOwn(portalStarters, area.id) ? portalStarters[area.id] : null;
    if (!starter) continue;
    for (const text of starter.routine) {
      if (!area.routine.some((item) => item.text.trim() === text))
        area.routine.push({
          id: uid(),
          text,
        });
    }
    for (const text of starter.tasks) {
      if (!area.tasks.some((item) => item.text.trim() === text))
        area.tasks.push({
          id: uid(),
          text,
          done: false,
        });
    }
    for (const [name, url] of starter.links) {
      if (!area.links.some((link) => linkKey(link.url) === linkKey(url)))
        area.links.push({
          id: uid(),
          name,
          url,
        });
    }
    if (!area.notes.trim()) area.notes = starter.notes;
  }
  data.portalStartersAdded = true;
  return data;
}
