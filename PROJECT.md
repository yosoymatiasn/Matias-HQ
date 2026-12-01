# Personal HQ — living project notes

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
Dashboard and Around NYC are the main destinations. Daily rhythm opens standalone routine checklists directly. Areas hold topic-specific cards, including routines with their own Dashboard schedules. Backup controls sit in a disclosure at the bottom. Visibility and pinning are separate desktop preferences. The drawer closes after choosing a destination, clicking the backdrop, or pressing Escape. Mobile uses a closed-by-default drawer and preserves desktop preferences.

## UI refinement
Unified panel spacing and responsive grid breakpoints; bounded content width; improved wrapping, focus rings and touch targets. Sidebar now slides rather than toggling display, with inert hidden content and a fading overlay. Navigation-only entrance animation avoids replaying motion on every task change. Dialog, card and toast transitions honor reduced-motion preference. Visual browser verification remains pending environment support.

## Around NYC
A personal collection in the sidebar. Editable category cards group saved links by activity. Add a link directly to a category or use Save link to put it in Unsorted. Edit a link to move it, and use stars, search, and the Nearby, Free, and Drop-in filters to narrow the collection. Saved links and category order use the same local data and backup as the rest of HQ.

Recurring schedules are optional on Around NYC links. Weekly weekdays and monthly weekday ordinals use New York time, with optional hours, date bounds, and an event link. Coming up offers Next 3 days, Tonight, and This weekend, with a separate three-item preview on Dashboard. This is a planning cue based on saved schedules. Follow the event link for current availability and confirm plans in Calendar.

Around NYC saves manual card order and link order within each card. With filters on, reordering only changes the visible items' positions relative to each other. Press and hold a card heading or a link to reorder it. Coming up sorts by date and time.

## Para leer
Spanish shows one reading per local calendar day from a curated set of original links. The rotation mixes fiction, explainers, reporting, and transcripts. Otra lectura moves to the next pick, and the change survives reloads and backups. Personal HQ stores links and metadata without fetching the original text or calling an AI service.

## Portal cards and Profile
Every life area has editable cards. Use the Add card tile or a card’s options button to customize the layout. Hold a heading to move a card. Multiple cards can share a type. Existing content stays in its original data or moves into the appropriate new Acting card while retaining item IDs.

Prefer editing content in place. Click into a note to write, enter reminders at the end of their list, and use a small plus tile for new people or links on a person’s profile. Keep icon controls labeled for assistive technology. Use dialogs for actions that need several fields.

Para leer shows the daily pick from its editable reading pool. Profile opens with Matías’s avatar and a compact strip you can scroll through to see saved photos. Expand Lately to see more moments. Profile cards use the same drag and editing controls as life areas. Photo uploads save small previews in the browser and JSON backup. Add a link when you want to get to the original file.

## Optional portal tabs
Acting starts with Work, Materials, and Resources. Other life areas begin with a single view and can add tabs as needed. Card options move a card to a tab. Removing a tab keeps its cards. Acting keeps its Headshots gallery in Materials. Profile has a separate gallery for personal photos.
