# Personal HQ — living project notes

This document preserves product principles, shared layout rules and design history. Older implementation, Profile and scheduling descriptions are historical. Use [README.md](README.md) for current setup/product behavior, [AGENTS.md](AGENTS.md) for engineering boundaries and [MIGRATION.md](MIGRATION.md) for verified migration/release status.

## Principles
- Give one chosen action the clearest place on Today. Keep other work accessible in its area or queue.
- Make the first step concrete. An optional cue can tie it to something that already happens during the day, and a short version gives you a way to keep practicing on busy days.
- Carry unfinished work forward by choice. A short practice counts for today while the original task stays available.
- Give activities the rhythm they need. A daily routine, a planned session, a weekly review, and a one-off task serve different purposes. Test those distinctions in use before adding scheduling controls.
- Keep the interface quiet. Use plain labels, keep optional actions out of the way, and put longer reflections in Obsidian. Judge success by whether HQ helped you start something that mattered.
- Lead with the fields and actions people need for the usual workflow. Group specialized settings in a clearly labeled disclosure, and open it when a hidden field needs attention.
- Put recurrence and date controls behind Schedule in general-purpose editors. Show the saved date or repeat pattern in the collapsed row when it helps.
- Use plain field labels across dialogs. Let fields be blank when the workflow allows it. Keep delete and remove actions visible in the footer. Use the shared line chevron for expandable settings.
- Use a pencil to edit an individual item. Use the ellipsis for card and section settings.

## Shared card layout

Use the same grid on Dashboard, Areas, Pinboard, People profiles, and Around NYC. The grid records where cards belong and measures what fits on screen. Cards keep their source IDs and content. A Dashboard pin has its own position while editing the source card and its settings.

| Available board width | Layout |
| --- | --- |
| Two main columns can each be at least 300 px | Two columns. Dashboard gives the left column slightly more space for Focus and Coming up. Other boards use equal columns. Each column can hold a pair of half-width cards. |
| At least 480 px, with room for one main column | Full-width cards and eligible pairs of half-width cards. Read top to bottom, left to right within a pair. |
| Below 480 px | One card per row, using the compact arrangement. |

- Measure the board after the sidebar and page padding take their space. Available widths, preferred card widths, and spacing determine the rendered grid. A card can temporarily use its full column. A gallery or reading card set to Both columns spans the board on a wide layout.
- Use a 24 px standard gap or 12 px Compact or 32 px Roomy. The single-card stack uses 16, 8, or 24 px respectively. Keep global and page-level spacing preferences.
- Save the column and relative vertical order when the user arranges cards. Close vertical gaps. Preserve open space next to a card when filling it would change the arrangement. Keep a widening card anchored and move any obstructed neighbor to the first available position below it in the same main column. A card spanning both main columns clears both before the cards below it.
- Each card uses its natural content height. Wide layouts can stack a card beneath the shorter side of a pair. Compact pairs share a row so the next row follows them in reading order. Photo framing follows the photo reference across reflow and width changes.
- Derive compact order from desktop placement, using saved row and column order before measuring content. Honor any explicitly saved compact arrangement. A deliberate drag in compact or single layout edits the shared compact arrangement. Resizing the window, opening the sidebar, changing spacing, revealing a scheduled routine, and adding content resolve positions without saving them.
- Grab the top edge of a card to move it. A quiet grip appears on hover. Mouse and trackpad drags start on movement. On touch, hold the top edge until the card lifts, then drag. A swipe before the hold scrolls. The card follows the pointer and the board previews the result by moving the other cards and leaving an opening. Target the middle of a compatible card to swap or a gap to insert. The board uses the positions at pickup to keep the preview steady as cards move. Release to save the shown arrangement, or press Escape to cancel. Use the width menu to resize.
- The grid keeps the existing `slots[4]` and `slots[2]` backup format. A row is an ordering anchor. The renderer derives pixel positions and honors the saved sides of half-width cards when they fit. Keep slots for hidden cards and other tabs. A returning scheduled routine yields to an occupied slot.

## Framework migration (December 2026)

React, TypeScript and Vite are approved for an incremental migration focused on human-readable code. Existing behavior, CSS and v1 data remain the contract. [MIGRATION.md](MIGRATION.md) is the technical reference; Trello tracks progress. Source now lives in root `index.html`, `src/` and `public/`; `dist/` is generated. The buildless decision below describes the first version.

## First version
Home priorities and tasks, eight editable life areas, per-area tasks, daily routine definitions and completion, external resources, lightweight notes, add/delete areas, JSON backup and restore, browser-local persistence and responsive layout.

## Decisions
- Buildless HTML/CSS/JavaScript: no dependencies or backend needed for this first version.
- Today’s focus saves an optional intention and a reorderable list of selected tasks by date. The Today action on a task adds it to the plan. Completing a linked priority uses the original task’s checkbox state.
- Any task can have a due date. Coming up groups overdue tasks, tasks due today, and tasks due in the next seven days alongside the Around NYC event preview.
- Open Daily History from **History** in the top bar. It shows routine checkoffs, focus, task completions, and optional inputs grouped by local date.
- Relationships has People profiles with optional birthdays and Obsidian links. Each person has reorderable Notes, Links, and Reminders cards. Upcoming birthdays and dated reminders appear in Coming up. Reminders can also be chosen for Today’s focus.
- Tasks, reminders, and routine steps support named web and Obsidian links. The same links appear on their original items and in Focus and Upcoming.
- The sidebar lists areas and has an add control in the Areas heading. Galleries can appear on the Dashboard as pinned cards.
- Routine completion keys use the browser's local calendar date. Definitions persist across days.
- Seed routines are illustrative and editable. Personal tasks start empty.
- Browser storage is the data source; private hosting does not imply cross-device sync.
- Export/import supplies manual portability. Import replaces current contents after confirmation.

## Limitations and next steps
Calendar integration, cloud sync, and task scheduling are still pending. Portal links support web addresses and Obsidian note shortcuts. Data is not encrypted by the application. Use the app for two weeks before extending the model. Next: refine portal contents from real usage and decide whether sync is needed.

### Backlog

- **Subareas.** Explore reusing the People profile layout for one level of nesting. Start with Learning → History as a trial. Each subarea would have its own cards, tasks, and links. Keep tabs for organizing cards within a page. Open a subarea by clicking its name and add one with a small plus tile at the end of the list. Relationships would retain its People directory, birthdays, and reminders on Dashboard. Keep Spanish in the sidebar while it serves as a daily practice shortcut.

## Sidebar controls
Dashboard and Around NYC are the main destinations. General routines can live in a Routines Area alongside other Areas. Each Routine card can set its own Dashboard schedule. Existing standalone routines migrate into Routines, and legacy routine bookmarks open the migrated cards. Backup controls sit in a disclosure at the bottom. Visibility and pinning are separate desktop preferences. The drawer closes after choosing a destination, clicking the backdrop, or pressing Escape. Mobile uses a closed-by-default drawer and preserves desktop preferences.

## UI refinement
Unified panel spacing and responsive grid breakpoints; bounded content width; improved wrapping, focus rings and touch targets. Sidebar now slides rather than toggling display, with inert hidden content and a fading overlay. Navigation-only entrance animation avoids replaying motion on every task change. Dialog, card and toast transitions honor reduced-motion preference. Visual browser verification remains pending environment support.

## Around NYC
A personal collection in the sidebar. Editable category cards group saved links by activity. Add a link directly to a category or use Save link to put it in Unsorted. Edit a link to move it, and use stars, search, and the Nearby, Free, and Drop-in filters to narrow the collection. Saved links and category order use the same local data and backup as the rest of HQ.

Recurring schedules are optional on Around NYC links. Weekly weekdays and monthly weekday ordinals use New York time, with optional hours, date bounds, and an event link. Coming up offers Next 3 days, Tonight, and This weekend, with a separate three-item preview on Dashboard. This is a planning cue based on saved schedules. Follow the event link for current availability and confirm plans in Calendar.

Around NYC saves manual card order and link order within each card. With filters on, reordering only changes the visible items’ positions relative to each other. Grab a card at its top edge. Press and hold a link to reorder it. Coming up sorts by date and time.

## Para leer
Spanish shows one reading per local calendar day from a curated set of original links. The rotation mixes fiction, explainers, reporting, and transcripts. Otra lectura moves to the next pick, and the change survives reloads and backups. Personal HQ stores links and metadata without fetching the original text or calling an AI service.

## Portal cards and Profile
Every life area has editable cards. Use the Add card tile or a card’s options button to customize the layout. Grab a card at its top edge to move it. Multiple cards can share a type. Existing content stays in its original data or moves into the appropriate new Acting card while retaining item IDs.

Prefer editing content in place. Click into a note to write, enter reminders at the end of their list, and use a small plus tile for new people or links on a person’s profile. Keep icon controls labeled for assistive technology. Use dialogs for actions that need several fields.

Para leer shows the daily pick from its editable reading pool. Profile opens with Matías’s avatar and a compact strip you can scroll through to see saved photos. Expand Lately to see more moments. Profile cards use the same drag and editing controls as life areas. Photo uploads save small previews in the browser and JSON backup. Add a link when you want to get to the original file.

## Optional portal tabs
Acting starts with Work, Materials, and Resources. Other life areas begin with a single view and can add tabs as needed. Card options move a card to a tab. Removing a tab keeps its cards. Acting keeps its Headshots gallery in Materials. Profile has a separate gallery for personal photos.
