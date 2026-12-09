# Personal HQ — living project notes

Product principles and shared layout rules for Personal HQ. See [README.md](README.md) for setup and feature guidance, [AGENTS.md](AGENTS.md) for engineering guidance, and [Trello](https://trello.com/c/HXSqkQco) for the backlog.

## Principles
- Give one chosen action the clearest place on Today. Keep other work accessible in its area or queue.
- Make the first step concrete. An optional cue can tie it to something that already happens during the day, and a short version gives you a way to keep practicing on busy days.
- Carry unfinished work forward by choice. A short practice counts for today while the original task stays available.
- Give activities the rhythm they need. A daily routine, a planned session, a weekly review, and a one-off task serve different purposes. Test those distinctions in use before adding scheduling controls.
- Keep the interface quiet. Use plain labels, keep optional actions out of the way, and put longer reflections in Obsidian. Judge success by whether HQ helped you start something that mattered.
- Use the shared focus color and 2 px width. Show a bottom line while editing a field. Use an inset outline for keyboard focus on compact controls, an underline for text actions, and a leading line in wide result rows. Keep focus distinct from selection. Let the browser decide when to show keyboard focus and use system colors in forced-colors mode. Programmatically focused headings keep their resting appearance.
- Lead with the fields and actions people need for the usual workflow. Group specialized settings in a clearly labeled disclosure, and open it when a hidden field needs attention.
- Put recurrence and date controls behind Schedule in general-purpose editors. Show the saved date or repeat pattern in the collapsed row when it helps.
- Use plain field labels across dialogs. Let fields be blank when the workflow allows it. Keep delete and remove actions visible in the footer. Use the shared line chevron for expand and collapse controls.
- Use a pencil to edit an individual item. Use the ellipsis for card and section settings. Give icon controls accessible names. Prefer in-place editing for simple changes and use dialogs for actions with multiple fields.

## Card types and pages

Dashboard, Pinboard, and Areas can own any general HQ card. Pinboard is a place to work across topics. Areas organize work by subject. Favorites first appears through the music player and can live on any of these boards.

Dashboard’s built-in Focus and Coming up cards belong to Dashboard. A custom Upcoming card can move with its filters. Around Town keeps its own categories, places, and event schedules. People profiles keep the general cards they already support and can own a person’s own Checklists.

Moving a card changes where it lives. A Dashboard pin shows the same card without moving it. Moving a pinned card onto Dashboard replaces its pin with the card in the same position.

## Shared card layout

Use the same grid on Dashboard, Areas, Pinboard, People profiles, and Around Town. The grid records where cards belong and measures what fits on screen. Cards keep their source IDs and content. A Dashboard pin has its own position while editing the source card and its settings.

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
