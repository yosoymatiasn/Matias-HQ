# Personal HQ

A browser-local daily launchpad, migrating incrementally to React, TypeScript and Vite. The current interface and v1 data format are preserved. [MIGRATION.md](MIGRATION.md) records the approved approach and remaining stages.

Use Node 24.18.0 (`nvm use`), then:

```sh
npm ci
npm run dev
```

Open http://localhost:4173, or the existing http://127.0.0.1:4173 address used for Spotify. Keep using the same hostname: their browser storage is separate. Both dev and preview fail if port 4173 is busy rather than silently changing origin.

Edit `src/` for React/TypeScript features, `public/legacy/` for features still being migrated, `public/*.css` for the existing styles, and root `index.html` for the shell and ordered classic scripts. **Do not edit `dist/`: it is generated.**

```sh
npm run build
npm run preview
```

After a build, the original `python3 -m http.server 4173 --directory dist` workflow still works. Hosting continues to serve `dist/` through `.openai/hosting.json`; build locally before creating a hosted candidate. Deployment requires explicit approval. `?hq-legacy=1` temporarily disables all migrated React card bodies, headers, settings, sidebar, top bar, Area tabs, inline action text, completion, Focus/details buttons, quick-date fields, action-details forms, composed source/Upcoming rows, Focus panels/dialogs, Routine schedule fields, Task containers and Upcoming sections/fixed Coming up header for comparison without changing stored preferences.

Data is stored in this browser's localStorage. A fresh workspace starts empty. Export backup saves a versioned JSON file with your HQ data, preferences, and stored photo thumbnails. External files such as original photos and Obsidian notes are referenced by links and need their own backups. Import backup accepts older HQ exports and replaces current data after confirmation once the browser saves the replacement. Devices and browser profiles do not sync. External fonts are optional; system fonts work offline.

In the sidebar, select a group heading to collapse or expand it. Areas without a group appear as top-level links. Open **Manage Areas** beside **Areas** to create or rename groups and drag groups and Areas into the order you want. Dragging a grouped Area reveals a drop target beneath the list that removes it from its group. You can also click a grip for move controls and choose **No group**. **Save changes** applies the arrangement to the sidebar. You can pick an optional group when adding an Area. Backups include group names, membership, order, and expanded state.

Use **Add card → Routine** in any Area. Keep general routines together in a **Routines** Area and put topic-specific routines in their own Areas. Use **Card settings → On Dashboard** to show each routine all day, during a time window, or keep it in the Area. Existing standalone routines move automatically to Routines, and their old links open the corresponding card there.

Use **History** in the top bar to review a day’s intention, completed activity, Focus priorities, and daily log. Pick a day in the week strip or use **Jump to date** to go further back. A dot marks a day with a saved entry. Use **Open in Obsidian** in Daily log to open the selected day’s Obsidian note when configured. Use **Edit note** to update a past note. On today’s view, **Manage inputs** adds, hides, or deletes check-ins. Hiding keeps previously recorded values visible, and deleting removes the check-in and all its values after confirmation. **Undo** restores both. **Unfinished priorities** lets you bring a priority from the previous seven days into Today’s Focus. An overnight routine stays on the day its window began and resets when its next window starts.

Open a task, reminder, routine step, or Around NYC schedule to set it to repeat every day, on selected weekdays, or monthly. Monthly schedules can use a numbered day, the last day, or a weekday pattern such as the second Sunday. A numbered day or weekday occurrence is skipped in months that don't have it. Set an optional date range to limit when repeats occur.

Dashboard **Coming up** shows daily tasks while today's occurrence is open. Other repeating tasks show their next occurrence within the selected range and can be checked on the scheduled day. Custom Upcoming cards can preview future daily occurrences. Missed recurring occurrences do not accumulate, and completed occurrences stay in Daily History.

Use **Links → Add link** in a task or reminder to attach a named web or Obsidian link. In routine **Step details**, find links and Reading Rotation under **Additional actions**. Use **Add Spotify link** to attach a track or album. Older shortcuts attached to steps become item links. Unassigned shortcuts are saved in a **Saved links** card on the Dashboard.

Dashboard, Areas, Pinboard, and People offer the same common cards. Notes can be untitled. In Card settings, **Width** offers **Half**, **Full**, and **Wide** where supported. Half-column cards use a full column when they need more room. **View → Compact** tightens Notes and Links and hides their title from the card while keeping it in settings and search. A populated compact Links card has **Add link** in its options. An empty card shows it on the card.

Add a **Gallery** card wherever you want photos. **View → Standard** shows an inset single photo or a grid. **Compact** shows a single photo edge to edge or multiple photos in a strip that scrolls when needed. **Frame** sets the shape for the entire Gallery. **Auto** uses original proportions for one photo and a consistent tile shape for several. The view and frame stay selected when the count changes. Click or tap a photo to open it, and use its pencil to edit its crop position or caption. Press and hold a thumbnail to reorder it. In the strip, use Card settings to add a photo.

Hover over a card to reveal its settings button on desktop, or Tab to it with the keyboard. The button stays visible on touchscreens.

Open **Media Library** in the account menu to upload and manage reusable photos. Galleries and your account picture can use the same saved preview with independent framing. Older Profile cards move to a regular **Personal** Area. To show an Area gallery on the Dashboard, pin it from the Area.

Drag a card by its top edge. The grip appears on hover. On touch, hold the same edge briefly to pick up the card. The card follows the pointer and its neighbors move to show where they’ll land. Drag over a compatible card to swap or between cards to insert. Release to use the arrangement on screen. Press Escape to cancel. Cards stay in their columns and close vertical gaps as their contents change.

Dashboard, Areas, Pinboard, People profiles, and Around NYC choose a layout based on the available board width. Narrow layouts follow the desktop arrangement until you move a card there. The phone stack shares the compact arrangement. Dashboard starts with Focus and Coming up on the left and routines on the right when both columns fit. A routine that reappears yields to cards occupying its saved spot. Each card uses its natural height. On wide layouts, the next card can fill the space beneath the shorter neighbor. See the [shared card layout](PROJECT.md#shared-card-layout) for the full rules.

Open **Appearance → Grid spacing** to set a default or choose a different spacing for the current page. The setting adjusts spacing in both directions and is included in backups.

Open **Dev → Sandbox** to compare cards, modules, dialogs, and pages side by side. Set each preview to a preset or enter a width from 200 to 1600 px. Previews use isolated sample data and the real app styles. To add a component, register its sample renderer in `public/legacy/sandbox.js`.

### Smoke checks

Use `npm test` for the original smoke assertions, shared-state bridge checks and extracted TypeScript presentation rules. The classic-script harness reads root `index.html` and `public/legacy/` in page order; it uses synthetic workspaces and storage. It covers startup, onboarding, legacy migration, task creation and completion through Focus, search, pins, backup restore and failure handling. `npm run typecheck` checks new TypeScript modules.

Use `npm run build && npm run test:browser` for the real React app in installed Chrome with disposable browser contexts. These tests never access your regular browser profile. They exercise editing, reload, cross-tab updates, backups, quota failure, React settings/grouped undo, Sidebar focus, Sandbox isolation, and desktop/mobile geometry. For targeted dev/static checks, set `HQ_TEST_SERVER=dev` or `HQ_TEST_SERVER=static` when running the browser suite. `npm run format:check` verifies the readable source formatting.

For layout changes, use the Sandbox Pinboard page to compare wide, compact, and 390 × 844 layouts, with the sidebar pinned and unpinned. Change Grocery list between half and full and check Photo framing and Reminders placement. Check the same layout on Dashboard and an Area. With the Spotify dock closed and open, scroll to the last action on the Dashboard and an Area and check that it can be tapped above the dock.

### Where things live

Unqualified JavaScript filenames below are in `public/legacy/` until their migration is verified.

| Concern | Entry points |
| --- | --- |
| React Notes/Links/Reading and compatibility | `src/features/notes/`, `src/features/links/`, `src/features/reading/`, `src/components/`, `src/domain/`, `src/state/`, `src/compat/`, and `public/legacy/react-bridge.js`. React reads immutable projections and commands resolve explicit source owners. `public/legacy/link-editor.js` retains the native link editor and its validation. `spanish-reading.js` shares Reading selection/progress and native dialogs with routine steps. `src/components/cards/CardHeader.tsx` owns all regular source-card titles/options, task progress, Gallery add controls and scheduled-routine headers; `card-controls.js` retains source/pin focus identity. `src/features/card-settings/` owns existing-card settings for all eight regular card types, with separate Routine, Gallery and Upcoming components; `card-settings.js` adapts the typed session to existing save/undo rules. Its separate dialog root survives board refreshes and is disposed before another editor replaces it. |
| Persistent sidebar | `src/features/sidebar/Sidebar.tsx`, `src/state/sidebar.ts`, `src/compat/mount-sidebar.tsx` and `public/legacy/sidebar-controls.js`. Navigation links remain mounted across routes; existing drawer, Area editor and backup logic stays shared with the fallback. |
| Top bar and Area tabs | `src/features/page-chrome/`, `src/state/page-chrome.ts`, `src/compat/mount-page-chrome.tsx` and `public/legacy/page-chrome.js`. React controls reuse existing editors, theme and tab operations; clock/weather updates and pointer reordering stay shared. |
| Workspace state and backups | `app.js` loads, migrates, validates, and saves the workspace. `backup.js` handles import and export. |
| Actions and daily views | `ActionRow.tsx` composes source/Upcoming row contents through `src/state/action-row.ts`, `src/compat/mount-action-rows.tsx` and `public/legacy/action-row.js`; date, Reading and music display have separate components. Live music uses its own subscription; existing services still handle playback and Reading commands. `src/features/focus/FocusRow.tsx` composes Focus rows using those same components. `FocusEditor.tsx` owns standalone/missing-source editing through `src/state/focus.ts`, `mount-focus-editor.tsx` and `focus-controls.js`; both renderers share validation/source writes. `FocusPanel.tsx` owns panel contents and the intention field through `focus-panel.js`; `FocusTaskDialog.tsx` owns picker/creation controls through `focus-dialog.js`. The shared commands retain inline-save timing, eligibility, destination ordering and source creation. The outer layout host, reorder controller and native dialog shell remain shared. `src/features/actions/ActionText.tsx` owns inline titles/notes through `src/state/action-text.ts`, `src/compat/mount-action-text.tsx` and `public/legacy/action-text.js`. `ActionCompletion.tsx` and `public/legacy/action-completion.js` share source/Focus completion transactions with the fallback. `ActionButtons.tsx` owns Focus/details/removal buttons through `public/legacy/action-buttons.js`; `QuickDateFields.tsx` owns date-popover fields while the shared controller retains placement, dismissal and saving. `src/features/actions/details/` owns details form sections through `src/state/action-details.ts` and `src/compat/mount-action-details.tsx`. `public/legacy/action-details.js` shares validation/source writes with the native fallback; the native dialog retains submit/save/close and focus return. `src/domain/actions.ts` records source identity. `task-dates.js` finds and edits source actions. `recurrence.js` shares date rules and controls with Around NYC. `action-schedule.js` handles occurrence dates and completion lookup for tasks and routine steps. `today-plan.js` links actions to Focus. `daily-history.js` records completion. `upcoming.js` combines dated and repeating actions, birthdays, and NYC occurrences using per-view filters. |
| Task cards | `src/features/tasks/TaskCard.tsx`, `src/state/task-card.ts`, `src/compat/mount-task-cards.tsx` and `public/legacy/task-card.js` own active/completed list hosts, Completed disclosure and inline Add. TaskCard and RoutineCard share `InlineActionAdd`. Source resolution, completion grouping, session disclosure state and append/save/focus commands remain shared with the fallback. Native reorder/transfer and outer layout hosts are retained. |
| Upcoming views | `src/features/upcoming/`, `src/state/upcoming-view.ts`, `src/compat/mount-upcoming.tsx` and `public/legacy/upcoming-view.js` own sections/list hosts and the fixed Coming up header. Shared task/birthday selectors and NYC presentation retain occurrence/filter rules; each card/pin keeps its own disclosure state. Native filters, board timers and layout remain shared. |
| Routine cards and scheduling | `src/features/routines/RoutineScheduleFields.tsx` supplies both card settings and the standalone Dashboard schedule editor. `src/state/routine-schedule.ts` and `src/compat/mount-routine-schedule.tsx` define its session/lifecycle; `dashboard.js` retains shared validation, immediate saves, reset/pin rules and grouped undo. `RoutineCard.tsx` owns notes, lists and Add-step forms, composing shared ActionRow components. `routine-card.js`, `src/state/routine-card.ts` and `src/compat/mount-routine-cards.tsx` keep source ownership, inline saving, pointer-safe note collapse and fallback lifecycle explicit; outer layout hosts and reordering stay shared. |
| Cards and layout | `portal-cards.js` renders shared cards and `card-layout.js` arranges the shared slot grids. `dashboard.js` places Dashboard cards and resolves pins to their source. `reorder.js` handles drag input. |
| Images and account menu | `media.js` stores and migrates shared photo previews. `profile.js` edits photos and crops and migrates older Profile cards. `src/features/page-chrome/TopBar.tsx` renders the menu and avatar; `account.js` retains appearance services and fallback markup. |

### Spotify

1. Open HQ at `http://127.0.0.1:4173/` or its HTTPS address. If you already use `http://localhost:4173/`, export a backup there and import it at the new address to carry your data over.
2. In the Spotify developer dashboard, create a personal app using your Premium account. Select Web API and Web Playback SDK, and add the exact redirect URI shown in **Music → Settings**.
3. Paste the app's **Client ID** into Music settings and choose **Connect Spotify**. Complete sign-in on Spotify.

The default background playlist is Spotify's *Jazz for Study*. You can choose another playlist in Music settings. **Back to jazz** resumes the background playlist from its saved position in this tab. Add a Spotify track or album to a task, reminder, or routine step in any Area. The dock shows the album track number and links back to the task and its notes. It remembers whether it was open when you navigate or refresh the tab. After the last track in an album task ends, HQ stops Spotify playback and the task shows **Album finished** with **Replay**. Turn on **Keep playing after this album** in the expanded dock to let Spotify autoplay continue for that listen, including after a refresh. Further tracks play independently of the completed listen. If you finished listening elsewhere, open the task details and tick **Album finished** under its Spotify attachment. Check off the task when you're ready.

Expand the player and choose **Save to Favorites** to keep the current track. On the first save, choose Dashboard or an Area for the **Favorites** card. Choose any track on the card to play it. Use **Card settings → Move to** to move Favorites to another Area. HQ backups include favorites, task attachments, listening bookmarks, and the background playlist. Spotify sign-in is stored separately in the browser, and streaming requires an internet connection.
