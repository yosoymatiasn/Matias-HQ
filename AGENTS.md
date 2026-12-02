# Matias HQ development reference

Use the existing `personal-hq` checkout. Read [README.md](README.md) for setup and user-facing behavior, the [Trello development reference](https://trello.com/c/HXSqkQco) for priorities and integrations, and the [Work playbook](https://trello.com/c/0fTIN1kK) for session workflow. [PROJECT.md](PROJECT.md) records design history. Its older startup, Profile, and scheduling descriptions may differ from the current code.

## Architecture and entry points

HQ is a static, hash-routed app built with plain HTML, CSS, and JavaScript. Edit `dist/` directly. There is no package install, build step, or application backend. `dist/index.html` defines the shell, dialogs, and load order. Classic scripts share globals. `app.js` loads last, owns `state`, routes and renders into `#main`, and delegates UI events through data attributes. Preserve script order and update the relevant asset version query when changing a served script or stylesheet.

| Concern | Start in `dist/` |
| --- | --- |
| Cards and ownership | `portal-cards.js` for `portalById`, `portalCardItems`, `portalCardMarkup`, and settings. `dashboard.js` resolves pins and visible routines. `portal-tabs.js`, `pinboard.js`, and `people.js` handle their respective views. |
| Layout and interactions | `card-layout.js` measures cards, plans and previews the grid, and saves the previewed arrangement on release. `reorder.js` handles pickup, movement, scrolling, and cancellation. `style.css` and `themes.css` define shared styling and theme tokens. |
| Sidebar Areas | `area-organizer.js` shares the sidebar section order and edits a draft through Manage Areas. Save writes group names, membership, and order together. |
| Actions and scheduling | `app.js` has `collection` and `row`. `task-dates.js` has `taskLists`, inline edits, and moves. `action-schedule.js` computes occurrences and completion. `daily-history.js` owns `setTaskDone`. |
| Daily and scheduled views | `today-plan.js` resolves Focus links. `upcoming.js` serves Dashboard Coming up and reusable Upcoming cards. `daily-routines.js` migrates legacy standalone routines and renders shared routine notes. `nyc-schedules.js` computes NYC occurrences and Calendar drafts. |
| Supporting features | `media.js` and `profile.js` manage previews, references, and crops. `account.js` owns appearance and the top bar. `search.js`, `weather.js`, `spanish-reading.js`, and `music.js` with `spotify-auth.js` own their respective features. |

## Invariants

- **Cards have a source owner.** Dashboard pins point to Area cards by owner and card ID. Standalone routines migrate into the regular Routines Area and retain legacy bookmark redirects. Edit the source through shared helpers. Legacy cards can still read owner-level lists through `portalCardItems`. Live card settings save immediately and group changes from a settings session into one undo that preserves card contents.
- **The Gallery owns frame shape.** Auto uses the original proportions for one photo and a consistent tile shape for several. Each photo retains independent crop positions for single and tile views. Startup and backup restore migrate older framing while preserving card IDs, item IDs, and pins.
- **Card view belongs to the source card.** Notes, Links, and Galleries share Standard and Compact. A Compact Gallery shows one photo edge to edge and multiple photos in a strip with fixed thumbnail widths capped by available space. Older Gallery settings migrate to the view matching the current photo count. Compact keeps the saved title and the shared top-edge grip.
- **Layout follows board width and saved intent.** Positions are stored per owner in `slots[4]` or `slots[2]` as card ID, row, and start. Rows express order and rendered heights determine spacing. Derive compact order before measuring content. Keep preferred widths separate from effective widths and preserve positions for hidden cards, other tabs, and routines that return. See the [shared layout rules](PROJECT.md#shared-card-layout).
- **Grid drags preview the arrangement they save.** The top-edge grip is the card’s only pickup area. Resolve targets against the geometry captured at pickup. Apply the plan temporarily while dragging, save that plan on release, and restore the original geometry on cancellation.
- **Keep route selection and keyboard focus independent.** Sidebar links stay mounted on route changes so keyboard focus survives. Desktop row actions reveal on hover or visible keyboard focus, while touch keeps those actions available. Search destinations retain their own focus outline.
- **Actions have a source and, when repeating, a date.** Focus links use a stable `taskKey` when available and retain snapshots for unresolved sources. Preserve the key when moving items. Upcoming derives rows from source lists and each view’s filters. Route completion through `setTaskDone` so source state, History, and Focus agree.
- **Date boundaries differ by feature.** One-time actions use `done` and an optional due date. Recurring routine steps use date-keyed `completions`; other recurring actions use date-keyed History entries. Legacy routine steps default to daily and other actions default to one-time. HQ dates are browser-local. Routine reset can follow its card’s window start across midnight. NYC occurrences use `America/New_York`.

## Persistence and limits

`app.js` owns the version-1 JSON workspace at `localStorage['personal-hq-v1']`. It contains owners and cards, dated plans and history, preferences, NYC entries, and JPEG previews. Crops live on references. A new workspace starts empty. For schema changes, check `valid()`, `initializeHqState()`, and the feature validators together. Preserve IDs and existing data across startup and restore. `backup.js` accepts legacy exports and saves the validated replacement before switching the active session.

Storage belongs to the browser profile and origin. Same-origin tabs receive storage updates, while cross-device portability uses manual JSON backup. Storage is quota-limited and the Media Library caps new preview data at 2.5 million characters. Backups carry previews and links. Original files and Spotify sign-in live separately. HQ has no IndexedDB, service worker, or background scheduler. Calendar drafts and Trello links open external apps.

## Preview, checks, and deployment

1. From this directory run `python3 -m http.server 4173 --directory dist`. Open [the local preview](http://localhost:4173/). For Spotify use the exact origin and redirect URI described in the README. **Dev → Sandbox** renders production components with isolated fixtures at configurable widths.
2. Run `node --test tests/smoke.test.cjs` with Node.js 18+. It loads scripts in page order using a simulated DOM and storage. Use a real browser for CSS, pointer input, dialogs, and external integrations.
3. Exercise the affected workflow on desktop and mobile, then reload if it writes data. For layout changes, check the same viewport with the sidebar pinned and unpinned, the former 1001/1000 px jump, and a 390 px viewport. Use the Sandbox Pinboard page for the layout fixture. For action changes, check source, Focus, Upcoming, and History together. For persistence changes, try a legacy export and a failed restore using disposable data.
4. Deploy only with explicit approval. Open the existing ChatGPT Site and use the project ID in `.openai/hosting.json` (the Site is listed as **Personal HQ**). Sites serves `dist/` as static files. Verify the candidate in preview, save the version through Sites, preserve the existing audience, and confirm deployment status before reporting a release.
