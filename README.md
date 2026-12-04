# Personal HQ

A browser-local daily launchpad built with React, TypeScript and Vite, retaining tested JavaScript domain and browser services. The current interface and v1 data format are preserved. [MIGRATION.md](MIGRATION.md) records the architecture, verified migration and pending release checks.

Use Node 24.18.0 (`nvm use`), then:

```sh
npm ci
npm run dev
```

Open http://localhost:4173, or the existing http://127.0.0.1:4173 address used for Spotify. Keep using the same hostname: their browser storage is separate. Both dev and preview fail if port 4173 is busy rather than silently changing origin.

Edit `src/` for React/TypeScript features, `src/runtime/` for retained JavaScript modules, `src/styles/index.css` for the ordered stylesheet entry, and root `index.html` for static dialog hosts. `src/app/start-runtime.ts` preserves startup order through explicit imports; `public/theme-init.js` only applies the pre-paint theme. **Do not edit `dist/`: it is generated.**

```sh
npm run build
npm run preview
```

After a build, the original `python3 -m http.server 4173 --directory dist` workflow still works. Hosting continues to serve `dist/` through `.openai/hosting.json`; build locally before creating a hosted candidate. Deployment requires explicit approval. `?hq-legacy=1` selects the comparison renderer in development/tests only. Production always uses React; rollback uses the previous verified artifact at the same origin.

**Sandbox previews:** Vite generates `sandbox.html` and hashed classic-script and CSS assets from the same React entry. The iframe keeps `sandbox="allow-scripts allow-forms"`; it cannot access browser storage or its parent’s workspace. This avoids requiring CORS headers on ordinary static hosting. Development serves the same isolated build on demand and invalidates it when source changes; use **Reset preview** to load the updated sample. Never edit generated preview assets. Tests interact inside actual frames, not only direct preview URLs.

Data is stored in this browser's localStorage. A fresh workspace starts empty. Export backup saves a versioned JSON file with your HQ data, preferences, and stored photo thumbnails. External files such as original photos and Obsidian notes are referenced by links and need their own backups. Import backup accepts older HQ exports and replaces current data after confirmation once the browser saves the replacement. If startup can’t open your saved workspace, HQ pauses editing and keeps the saved copy available for download. You can restore a backup or confirm starting fresh. Devices and browser profiles do not sync. External fonts are optional; system fonts work offline.

In the sidebar, select a group heading to collapse or expand it. Areas without a group appear as top-level links. Open **Manage Areas** beside **Areas** to create or rename groups and drag groups and Areas into the order you want. An insertion line shows where a group will land. Dragging a grouped Area reveals a drop target beneath the list that removes it from its group. You can also click a grip for move controls and choose **No group**. **Save changes** applies the arrangement to the sidebar. You can pick an optional group when adding an Area. Backups include group names, membership, order, and expanded state.

Use **Add card → Routine** in any Area. Keep general routines together in a **Routines** Area and put topic-specific routines in their own Areas. Use **Card settings → On Dashboard** to show each routine all day, during a time window, or keep it in the Area. Existing standalone routines move automatically to Routines, and their old links open the corresponding card there.

Use **History** in the top bar to review a day’s intention, completed activity, Focus priorities, and daily log. Pick a day in the week strip or use **Jump to date**. On a future date, use **Plan your focus** to set an intention and add, remove, or reorder existing tasks that are eligible for that day. The plan appears in **Today’s Focus** when the date arrives. A dot marks a day with a saved entry or Focus plan. Use **Open in Obsidian** in Daily log to open the selected day’s Obsidian note when configured. Use **Edit note** to update a past note. On today’s view, **Manage inputs** adds, hides, or deletes check-ins. Hiding keeps previously recorded values visible, and deleting removes the check-in and all its values after confirmation. **Undo** restores both. **Unfinished priorities** lets you bring a priority from the previous seven days into Today’s Focus. An overnight routine stays on the day its window began and resets when its next window starts.

Use **Add card → Check-ins** to show selected Yes or No check-ins on Dashboard, in an Area, on Pinboard, or on a People profile. Select one check-in or group related check-ins on a card. Use **Card settings → View → Compact** for a denser layout. Each card reads the same answers in **History → Daily log**. Name each check-in so **Yes** means you met your goal. A streak counts consecutive Yes answers and includes today as soon as it has an answer. If today is unanswered, the streak starts counting from yesterday. The seven-day strip distinguishes Yes, No, and unanswered days. Select a day in the strip to edit that check-in for that date. An empty card can open check-in setup or its card settings. Dashboard shows one **Log yesterday** prompt when a check-in shown on a card is missing yesterday’s answer.

Open a task, reminder, routine step, or Around NYC schedule to set it to repeat every day, on selected weekdays, or monthly. Monthly schedules can use a numbered day, the last day, or a weekday pattern such as the second Sunday. A numbered day or weekday occurrence is skipped in months that don't have it. Set an optional date range to limit when repeats occur.

Dashboard **Coming up** lists tasks by date. Reorder tasks in their source lists. Coming up shows daily tasks while today's occurrence is open. Other repeating tasks show their next occurrence within the selected range and can be checked on the scheduled day. Custom Upcoming cards can preview future daily occurrences. Missed recurring occurrences do not accumulate, and completed occurrences stay in Daily History.

Use **Links → Add link** in a task or reminder to attach a named web or Obsidian link. In routine **Step details**, find links and Reading Rotation under **Additional actions**. Use **Add Spotify link** to attach a track or album. Older shortcuts attached to steps become item links. Unassigned shortcuts are saved in a **Saved links** card on the Dashboard.

Dashboard, Areas, Pinboard, and People offer the same common cards. Notes can be untitled. In Card settings, **Width** offers **Half**, **Full**, and **Wide** where supported. Half-column cards use a full column when they need more room. **View → Compact** tightens Notes and Links and hides their title from the card while keeping it in settings and search. A populated compact Links card has **Add link** in its options. An empty card shows it on the card.

Add a **Gallery** card wherever you want photos. **View → Standard** shows an inset single photo or a grid. **Compact** shows a single photo edge to edge or multiple photos in a strip that scrolls when needed. **Frame** sets the shape for the entire Gallery. **Auto** uses original proportions for one photo and a consistent tile shape for several. The view and frame stay selected when the count changes. Click or tap a photo to open it, and use its pencil to edit its crop position or caption. Press and hold a thumbnail to reorder it, or open its photo editor and set **Position in gallery**. In the strip, use Card settings to add a photo.

Hover over a card to reveal its settings button on desktop, or Tab to it with the keyboard. The button stays visible on touchscreens.

Open **Media Library** in the account menu to upload and manage reusable photos. Galleries and your account picture can use the same saved preview with independent framing. Older Profile cards move to a regular **Personal** Area. To show an Area gallery on the Dashboard, pin it from the Area.

Drag a card by its top edge. The grip appears on hover. On touch, hold the same edge briefly to pick up the card. The card follows the pointer and its neighbors move to show where they’ll land. Drag over a compatible card to swap or between cards to insert. Release to use the arrangement on screen. Press Escape to cancel. Cards stay in their columns and close vertical gaps as their contents change.

On phones, the sidebar button and Spotify controls sit below the scrolling page. Open the sidebar to get to Dev. In task and card editors, the fields scroll while Save and Cancel stay in view.

Dashboard, Areas, Pinboard, People profiles, and Around NYC choose a layout based on the available board width. Narrow layouts follow the desktop arrangement until you move a card there. The phone stack shares the compact arrangement. Dashboard starts with Focus and Coming up on the left and routines on the right when both columns fit. A routine that reappears yields to cards occupying its saved spot. Each card uses its natural height. On wide layouts, the next card can fill the space beneath the shorter neighbor. See the [shared card layout](PROJECT.md#shared-card-layout) for the full rules.

Open **Appearance → Grid spacing** to set a default or choose a different spacing for the current page. The setting adjusts spacing in both directions and is included in backups.

Open **Dev → Sandbox** to compare cards, modules, dialogs, and pages side by side. Set each preview to a preset or enter a width from 200 to 1600 px. Previews use isolated sample data and the real app styles. To add a component, register its sample renderer in `src/runtime/sandbox.js`.

### Smoke checks

Use `npm test` for the original smoke assertions, shared-state bridge checks and extracted TypeScript domain, persistence and presentation rules. The harness builds the real ES-module runtime into an isolated VM artifact with test-only binding access; it uses synthetic workspaces and storage. It covers startup, onboarding, legacy migration, task creation and completion through Focus, search, pins, backup restore and failure handling. `npm run typecheck` checks TypeScript and the typed runtime adapters. `npm run lint` checks Hooks/effect dependencies, import direction, new cyclic edges, checking-directive placement and CSS correctness; development roots use Strict Mode to exercise cleanup. `npm run test:browser` builds its instrumented browser artifact in `.build/browser`; those hooks never enter the normal `dist` build. `npm run test:production` verifies the clean production artifact on desktop/mobile without application globals.

Use `npm run test:browser` for the real React app in installed Chrome with disposable browser contexts. These tests never access your regular browser profile. They exercise editing, reload, cross-tab updates, backups, quota failure, React settings/grouped undo, Sidebar focus, Sandbox isolation, and desktop/mobile geometry.

For focused runs, replace the example spec with the affected feature:

- Built app: `npm run test:browser -- tests/browser/dev-panel.spec.ts`.
- Vite development: first `npm run test:runtime:build`, then `HQ_TEST_SERVER=dev npx playwright test tests/browser/dev-panel.spec.ts`.
- Plain static hosting: `HQ_TEST_SERVER=static npm run test:browser -- tests/browser/dev-panel.spec.ts`.

These commands manage their own test server on port 4173 and refuse to reuse an existing server; do not stop a user's server to make room. Run suites sequentially because they share generated fixtures and output directories. `npm run format:check` verifies readable source formatting. `npm run test:styles` compares the production build with frozen v50 computed-style/geometry references; do not regenerate these from a refactored candidate.


For layout changes, use the Sandbox Pinboard page to compare wide, compact, and 390 × 844 layouts, with the sidebar pinned and unpinned. Change Grocery list between half and full and check Photo framing and Reminders placement. Check the same layout on Dashboard and an Area. With the Spotify dock closed and open, scroll to the last action on the Dashboard and an Area and check that it can be tapped above the dock.

### Where things live

React UI lives in `src/features/`, grouped by feature, with reusable cards/actions in `src/components/`. Each feature's data contract is in `src/state/`, and its `services.ts` describes the commands that its UI consumes; commands resolve the current workspace through explicit runtime modules. [AGENTS.md](AGENTS.md) contains the source map and behavioral invariants.

| Concern | Start here |
| --- | --- |
| Startup and main pages | `src/main.tsx`, `src/app/start-runtime.ts`, `src/app/AppPage.tsx` |
| Cards and layout | `src/features/boards/CardBoard.tsx`, `CardFrame.tsx`; `src/runtime/card-layout.js`, `reorder.js` |
| Feature UI and editors | `src/features/notes/`, `links/`, `reading/`, `tasks/`, `routines/`, `focus/`, `upcoming/`, `card-settings/` |
| History, People and NYC | `src/features/history/HistoryView.tsx`, `src/features/people/`, `src/features/nyc/` |
| Images and preferences | `src/features/gallery/`, `profile/`, `page-chrome/`, `sidebar/` |
| State and service boundary | `src/state/`, feature `services.ts`, `src/runtime/bridges/`, `src/runtime/react-bridge.js`, `src/compat/runtime-contracts.d.ts`, `src/compat/` |
| Dates and recurrence | `src/domain/calendar.ts`, `recurrence.ts`; `src/runtime/action-schedule.js`, `nyc-schedules.js` |
| Storage, legacy imports and backups | `src/persistence/`; active save/restore transactions in `src/runtime/app.js` and `backup.js` |
| Spotify and weather | `src/runtime/music.js`, `spotify-auth.js`, `weather.js`; respective React feature directories |
| Sandbox | `src/runtime/sandbox.js`, `tools/isolated-preview.ts` |

The workspace has one owner. React reads cached immutable projections and sends typed commands; local form drafts remain in components. Existing domain algorithms, browser dialogs, routing, layout/drag and integration services remain explicit JavaScript modules. Comparison renderer source is retained for dev/tests and isolated Sandbox hosts; normal production excludes comparison editors. History and regular pages compose directly in React without first creating native content. Normal page updates keep the React root and reconcile existing elements. Full-refresh draft resets are explicit; workspace replacement resets stale UI. `page-render.js` coordinates page transactions, while `editor-routing.js`, `task-view.js` and `browser-feedback.js` keep their responsibilities separate from workspace ownership.

The ordered `src/styles/index.css` imports palette tokens, foundation/layout, shared controls, feature sections, accessibility and Sandbox styles. Files are split at original boundaries; later refinements remain in their original cascade position. Vite generates hashed CSS for the main app and isolated previews. Shell element selectors are scoped with `:where` to avoid affecting new unrelated components without increasing specificity. `npm run format:check` includes these styles.

| Style concern | Owner |
| --- | --- |
| Palette/semantic colors, layout/motion, tint and focus values | `src/styles/tokens/` (existing `--green` remains the palette accent for compatibility) |
| Shared defaults, shell, native dialog refinements and accessibility | Named files in `src/styles/`; keep original override order |
| Dev, History and card-settings styles | CSS beside the respective `src/features/` components, imported only by the ordered style entry |
| Shared confirmation and removal controls | `src/components/confirmation.css`, `src/components/editor/removal.css` |

Component inputs such as `--photo-x/y`, grid positions, avatar crop, music position/dock height and Sandbox width stay local data, not theme tokens. Keep per-card tint overrides. Reuse existing values; do not create generic spacing/radius tokens merely because numbers happen to match. Existing class/data attributes also serve native controllers and comparison tests, so CSS Modules are optional for genuinely new isolated UI, not a blanket conversion.

Shared `Disclosure` lives in `src/components/editor/`. UI imports typed state/services rather than runtime controllers; shared components cannot import feature implementations. `domain/id.ts` and `persistence/media-validation.ts` are pure owners. `npm run architecture:report` reports static value-import cycles; it includes comparison/preview code and does not prove production initialization defects. The retained 71-module runtime group has 550 explicitly listed cyclic edges in `scripts/architecture-cycles.json`; new cyclic edges fail lint. Shrink that list as dependencies are removed. Never expand it just to silence a new cycle. Type-only contracts are allowed. No whole module/export was proven unused, so none was deleted speculatively.


### Spotify

1. Open HQ at `http://127.0.0.1:4173/` or its HTTPS address. If you already use `http://localhost:4173/`, export a backup there and import it at the new address to carry your data over.
2. In the Spotify developer dashboard, create a personal app using your Premium account. Select Web API and Web Playback SDK, and add the exact redirect URI shown in **Music → Settings**.
3. Paste the app's **Client ID** into Music settings and choose **Connect Spotify**. Complete sign-in on Spotify.

The default background playlist is Spotify's *Jazz for Study*. You can choose another playlist in Music settings. **Back to jazz** resumes the background playlist from its saved position in this tab. Add a Spotify track or album to a task, reminder, or routine step in any Area. The dock shows the album track number and links back to the task and its notes. It remembers whether it was open when you navigate or refresh the tab. After the last track in an album task ends, HQ stops Spotify playback and the task shows **Album finished** with **Replay**. Turn on **Keep playing after this album** in the expanded dock to let Spotify autoplay continue for that listen, including after a refresh. Further tracks play independently of the completed listen. If you finished listening elsewhere, open the task details and tick **Album finished** under its Spotify attachment. Check off the task when you're ready.

Expand the player and choose **Save to Favorites** to keep the current track. On the first save, choose Dashboard or an Area for the **Favorites** card. Choose any track on the card to play it. Use **Card settings → Move to** to move Favorites to another Area. HQ backups include favorites, task attachments, listening bookmarks, and the background playlist. Spotify sign-in is stored separately in the browser, and streaming requires an internet connection.
