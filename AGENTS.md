# Matias HQ development reference

Use this existing checkout. [README.md](README.md) explains setup and product behavior. [PROJECT.md](PROJECT.md) owns product principles and shared layout rules. [MIGRATION.md](MIGRATION.md) records the React migration and Site releases. [SYNC.md](SYNC.md) records the Mac–iPhone workspace sync plan and its verified checkpoints. [Trello](https://trello.com/c/HXSqkQco) owns priorities and integrations, and the [Work playbook](https://trello.com/c/0fTIN1kK) owns session workflow.

Matías delegates implementation-level decisions. Continue through verified checkpoints without repeated prompts; stop only for a genuine blocker or required deployment approval. **Deploy only with explicit approval.** Preserve behavior, data, CSS and URLs; avoid unrelated features or dependencies.

## Working efficiently

For release work, start with [Current release](MIGRATION.md#current-release). Consult historical checkpoints when their evidence matters. Start a change at the feature owner below, its state/service contract and affected tests. Follow dependencies as needed instead of rereading the whole project or reopening completed audits.

Keep changes cohesive and verify the affected behavior during iteration. Use the proportional checks below; broaden for shared state, persistence, startup, layout or release work. Do not repeat unchanged passing suites without a new change or unresolved concern. Update the existing canonical document when behavior, commands, boundaries or release status change; do not create parallel plans or copy test totals into every document. Historical counts are checkpoint evidence, not permanent targets.

## Incremental architectural improvement

During feature and bug-fix work, assess the design of the affected area and its immediate dependencies. Consider higher-level changes when concrete evidence shows that existing boundaries cause duplication, recurring defects, unnecessary coordination or difficulty testing logic independently. Make small, relevant, behavior-preserving improvements within the task; keep refactors separately reviewable where practical. For broader changes, document the problem, simplest viable approach and verification criteria before expanding scope.

Record worthwhile deferred improvements on the existing Trello board with the concrete problem, expected benefit and acceptance criteria; reuse an existing card when appropriate. Preserve intentional native boundaries. File size, retained JavaScript or an unfamiliar pattern alone do not justify a rewrite. Avoid speculative abstractions, unrelated cleanup and repeated whole-project audits without new evidence. Apply the verification rules below and update canonical documentation when a boundary changes.

## Architecture

HQ is a static, hash-routed React + TypeScript + Vite application. React and React DOM are the only runtime dependencies. The default build uses localStorage. The opt-in sync candidate adds Supabase and IndexedDB. See [SYNC.md](SYNC.md#local-opt-in-flow) for configuration and verification.

- Root `index.html` supplies static shell/dialog hosts. `public/theme-init.js` applies the pre-paint theme. The ordered `src/styles/index.css` owns CSS imports; Vite generates hashed styles for both the main app and opaque previews. Preserve cascade order when editing.
- `src/main.tsx` initializes services with the first native render deferred, attaches React renderers, mounts the first page, then opens any Sandbox dialog. `src/app/start-runtime.ts` preserves idempotent initialization order through explicit ES imports. Do not reintroduce shared classic-script globals.
- `src/features/` and `src/components/` own React UI. `src/state/` owns typed projections, commands and subscriptions; `src/domain/` owns extracted pure calculations; `src/persistence/` owns v1 contracts, validation, encoding, defaults and migration sequencing.
- `src/runtime/` retains tested JavaScript domain algorithms, integration services and imperative browser controllers as explicit modules. `app.js` owns the authoritative workspace and save/restore transactions. `page-render.js`, `editor-routing.js`, `task-view.js` and `browser-feedback.js` own page coordination, editor dispatch, shared task views and confirmation/toasts. `runtime/bridges/` contains feature adapters, including their sessions, renderer cleanup and projection caches. `react-bridge.js` composes those adapters and coordinates notifications; the assembly and feature adapters are checked against `src/compat/runtime-contracts.d.ts`; keep `@ts-check` before all imports in checked JavaScript; `src/compat/` adapts those controllers to React roots. Retaining a stable controller is preferable to rewriting its behavior solely to change language.
- Styles: `src/styles/index.css` is the only ordered entry, including feature-owned CSS. Palette/layout/tint/focus tokens have named owners; preserve values and their cascade positions. Dev/History/card-settings CSS is colocated; shared confirmation/removal styles stay in components. Keep native class/data contracts and runtime-supplied CSS variables. Frozen v50 snapshots cannot be regenerated from a candidate.
- `dist/` is generated output. Never edit it. Vite separates React, feature UI and application/services into cacheable chunks. `tools/isolated-preview.ts` separately generates the opaque-frame classic-script preview from the same entry.
- `src/compat/rendering-mode.ts` enables comparison renderers only in dev/test. Production ignores `?hq-legacy=1`; rollback replaces the deployed artifact. Native preview hosts remain in the isolated Sandbox build. Comparison source is retained for behavioral verification, not as a production failover. Test binding access is generated only for `.build/browser` and the VM harness, never normal `dist`.

## Source map

Start with the feature's React component and typed state contract; follow its command into the owning runtime module when investigating behavior. Paths in this table are relative to `src/`; a bare filename continues the preceding directory.

| Concern | Entry points |
| --- | --- |
| Page composition | `app/AppPage.tsx`, `state/page-view.ts`, `runtime/page-view.js`, `compat/mount-page.tsx` |
| Boards/cards | `features/boards/CardBoard.tsx`, `CardFrame.tsx`, `runtime/card-board.js`, `portal-cards.js`, `card-controls.js` |
| Card settings/creation | `features/card-settings/`, `runtime/card-settings.js`, `card-creation.js`; Routine/Gallery/Upcoming controls have separate components |
| Notes/Links/Reading | Respective `features/` directories; `runtime/link-editor.js`, `link-visuals.js`, `spanish-reading.js`, `reading-dialog.js` |
| Actions/Focus/Routines/Upcoming | Respective `features/` directories; `runtime/task-dates.js`, `action-schedule.js`, `today-plan.js`, `daily-routines.js`, `upcoming.js`; `domain/calendar.ts`, `recurrence.ts` |
| History | `features/history/HistoryView.tsx`, `HistoryLog.tsx`, `HistoryCheckIns.tsx`, `HistoryInputManager.tsx`; `state/history-view.ts`, `history-log.ts`; `runtime/daily-history.js`, `history-view.js`, `history-log.js` |
| Sidebar/page chrome | `features/sidebar/`, `features/page-chrome/`; `runtime/sidebar-controls.js`, `area-organizer.js`, `portal-tabs.js`, `account.js` |
| People/NYC | `features/people/`, `features/nyc/`; `runtime/people.js`, `nyc.js`, `nyc-schedules.js` and their view/editor adapters |
| Galleries/media/avatar | `features/gallery/`, `features/profile/`; `runtime/profile.js`, `media.js`, `gallery-dialog.js`, `media-library.js`, `avatar-editor.js` |
| Shared editor disclosure | `components/editor/Disclosure.tsx` |
| Pure IDs and media acceptance | `domain/id.ts`, `persistence/media-validation.ts` |
| Grid and drag | `runtime/card-layout.js`, `reorder.js`; [layout rules](PROJECT.md#shared-card-layout) |
| Integrations | `runtime/music.js`, `spotify-auth.js`, `weather.js`; React Music/Weather UI stays separate from service ownership |
| Search/Dev/Sandbox | `features/search/`, `features/dev/`; `runtime/search.js`, `dev-notes.js`, `sandbox.js` |

Import guards prevent UI→runtime/compat, shared components→features, and extracted pure helpers→UI/state/controller value dependencies. `scripts/architecture-cycles.json` records the existing cyclic edges; `npm run architecture:report` reports the current static graph, including comparison code. Lint rejects new cyclic edges. Review and shrink the baseline when extracting logic; never silently grow it. Leading `@ts-check` placement is enforced.

## State and lifecycle rules

One authoritative workspace. React uses `useSyncExternalStore` with immutable cached projections, not a second editable store. Keep snapshot identity stable until values change. Notify logical edits even when persistence fails. Do not clone media on playback ticks. Drafts are local; integration state has separate subscriptions.

Commands resolve current sources using explicit owner/card/item IDs and restoreId guards. Revalidate after asynchronous work or confirmation. Closed, replaced, restored or deleted-source sessions reject late writes. Copy caller-owned schedule/filter/crop inputs before storing. Guard duplicate submits and concurrent destructive requests. Preserve unknown imported fields.

One DOM owner per region. The main React root persists across ordinary updates; `app/page-controller.ts` coordinates ownership and `state/page-refresh.tsx` explicitly resets transient fields on full refresh. Store notifications alone do not reset drafts. Page/workspace keys and card source/placement keys define identity. Sandbox releases the root before native parent replacement; commit before measuring layout. React controls carry markers that prevent duplicate delegated native events. Flush pending title/action/Focus/Routine edits before teardown. Keep DOM capture/restore confined to native adoption and renderer disposal; ordinary page updates reconcile React state. Preserve intended drafts, selections, disclosures and semantic focus. Dispose feature adapters before the page adapter during HMR; page disposal is last.

`AppPage` directly composes Dashboard, Areas/tabs, People, Pinboard and NYC. `CardBoard` composes frames, headers and card bodies. Smaller adapters skip composed descendants. Sidebar links stay mounted across route changes. Dashboard greeting/clock/weather publish display updates rather than mutating React nodes. NYC partial refresh is synchronous because commands immediately query focus targets; archive expansion survives refresh and resets on leaving NYC.

`HistoryView` owns the complete dialog contents with one root. Its controller retains date selection, explicit refresh, commands and undo. Marker/check-in updates retain field DOM and local drafts; full date changes retain original reset behavior. Review disclosure survives close/reopen. Renderer replacement transfers log/jump/manage drafts, note selection and focus. A workspace replacement clears the old inline edit queue and closes History. Return focus to the current History button when no other dialog owns focus. Do not subscribe History to arbitrary board saves.

Native dialogs still own showModal/close, Escape, submission transactions, toast placement and focus return. Separate editor roots survive board refreshes. Unmount form and footer portals before close/replacement. Preserve native save/close/render order: exactly one save and one grouped undo. Live card settings intentionally close on cross-tab updates. Capture a pinned opener's source identity before render detaches it. Confirmation focuses Cancel and rejects acceptance if the active workspace changed.

## Behavioral invariants

- **Source versus placement:** Dashboard pins reference an Area and card; edits update that source. Preserve IDs/taskKey through moves, source-bound Undo and linked-Gallery deletion. Scheduled routines have explicit headers/settings; ordinary routine pins retain Add-step controls.
- **Tasks and Focus:** Complete through `setTaskDone` so source, Focus and History agree. Short Focus completion does not complete the source action. Missing and unavailable sources retain distinct labels/controls. New-task creation only creates a Dashboard Tasks card after a successful default submission. Preserve Add-field clearing and focus. Completed expansion comes from session state, not stale DOM: transfer commands may expand it before rendering.
- **Dates:** HQ uses browser-local dates. Calendar arithmetic may use UTC noon. NYC uses `America/New_York`. Preserve daily/weekly/monthly recurrence, skipped nonexistent dates and overnight routine-window reset. Dashboard Upcoming excludes Focus and previews daily tasks only today; custom Upcoming cards may preview future daily occurrences.
- **Inline edits:** The 300 ms queue applies immediately, flushes on blur/pagehide/disposal and survives failed saves. Ordinary cross-tab changes reapply pending edits; restored workspaces reject them. Dated notes keep their original day. Preserve pointer-safe collapse of an empty focused Routine note.
- **Reading:** Progress belongs to the source card; routines and pins share it. Unchecking one reading must not replace another current selection; unchecking a routine does not erase reading progress. Keep locale, web/Obsidian links, validation copy, trimmed fields and progress changed in another tab. Pool refresh returns focus to the item; save callback avoids a second native save.
- **History:** Preserve raw notes, No versus unlogged, zero/negative values, hidden historical inputs, type-specific units, date and source snapshots. Delete rechecks workspace/input identity after confirmation; Undo restores the input and dated values. Marker changes must not replace the note or input-creation draft.
- **Card settings:** Preserve immediate saves, grouped undo, source moves, supported widths/Compact options, Gallery framing and final-Upcoming-source protection. Creation uses draft-only Upcoming settings: zero sources disables Add without losing the draft. Blank titles, default tabs/colors and heading/replacement-input focus are intentional.
- **Media:** Preview preparation deduplicates and enforces existing limits. Supersede uploads when another file, media choice, preview removal, unmount or workspace replacement intervenes; never save a pending preview. Recheck in-use status after confirmation. Crops live on references: single/tile positions are independent. Avatar returning to its original photo restores its original crop; other selections reset to centered/100%.
- **Layout:** Save intended widths and slots separately from effective measured layout. Keep hidden-card and other-tab positions. Drag preview equals committed arrangement; cancellation restores original geometry. Initial measurement is synchronous. ResizeObserver notifications coalesce into requestAnimationFrame; disconnect/cancel stale observer work before replacing frames. Preserve 4-/2-column and phone ordering, hover/keyboard/touch affordances and top-edge-only card grips.
- **Integrations:** One Spotify SDK promise/player per application, independent of React remounts. Preserve request cancellation, stale-device/workspace checks, playback/bookmark session keys and native seek input-preview/change-commit timing. Verify album resume against the attached album and its current track list, including older bookmark IDs and Spotify relinking. Weather retains cache/request ownership and ignores late closed-dialog results. Outbound Obsidian/Calendar/Trello links retain exact behavior.
- **Search/Dev:** First Escape clears a nonempty search input; second closes. Dev capture drafts survive close; preserve trim/debounce, blank recovery, Done order and restore-guarded Undo. Do not test background editing while a modal remains open.

## Persistence

`persistence/workspace-v1.ts` describes current/legacy shapes; `workspace-validation.ts`, `workspace-migrations.ts`, `workspace-defaults.ts`, `workspace-preferences.ts` and `workspace-backup.ts` own acceptance and preparation. Feature validators/migrations remain shared. `workspace-storage.ts` preserves exact key/JSON/envelope behavior. `state/inline-edit-queue.ts` owns pending edits; `runtime/app.js` owns active-state replacement and save/recovery.

Preserve `localStorage['personal-hq-v1']`, workspace version 1 and `{format:'matias-hq-backup',version:1,data}` exports plus legacy raw imports. Interfaces are not validation-result type guards: historical unchecked fields, unknown extensions, optional fields and exception behavior must retain original acceptance. Keep migration order and idempotence. `legacy-starters.ts` is only historical content migration; new workspaces start empty.

Backup restore validates and writes the candidate successfully **before** replacing the active workspace. Sync may upload the replacement only after its IndexedDB commit. Opening the synced copy after a conflict commits the recovery record before showing that copy. Local saves compare the exact last accepted browser snapshot just before writing, keeping the pagehide flush synchronous. A stale save after an ordinary update retains the rejected tab's draft for export even if a later replacement arrives. This synchronous comparison still allows a narrow overlap when separate browser processes both compare before either writes. Ordinary save failure retains in-memory edits for export. Backups include JPEG previews, references, preferences and layout. Media preview additions are capped at 2.5 million characters. Original photos, Obsidian files and Spotify credentials are separate. Keep Spotify OAuth/music/session and weather cache keys unchanged.

Storage belongs to browser profile and origin. Keep hostname, scheme and port stable; path affects Spotify redirect. Never inspect/reset live user storage for tests. Use disposable contexts with synthetic fixtures. Cross-device transfer is manual JSON backup, not sync.

## Verification and release

Use Node 24.18.0 (`nvm use`), `npm ci`, `npm run dev`. Dev/preview use strict port 4173. Do not stop an existing user server. `npm run build` creates `dist`; `npm run preview` or Python can serve it. Hosting keeps `.openai/hosting.json` and its existing Site/project/audience.

Choose checks by impact:

- **Documentation only:** verify commands and referenced paths against their owners, check local links/anchors and run `git diff --check`. Application suites are unnecessary unless executable content changes.
- **Focused application changes:** run lint, typecheck, formatting and relevant logic/browser tests. Check affected UI in the browser; include frozen style checks for style changes. README has focused browser commands. Expand coverage when shared behavior is affected.
- **Shared infrastructure or release candidate:** run the full logic and built-browser suites, lint, formatting, clean-production tests and relevant Vite/Strict Mode checks; include frozen style tests for CSS/delivery changes. `npm run test:production` already runs typecheck and the normal build. Reuse an unchanged verified artifact rather than rebuilding after acceptance.

`npm run lint` covers Hooks, imports, cycle growth, directive placement and CSS correctness. `npm run test:browser` builds `.build/browser` with test hooks; `npm run test:production` serves normal dist without them. The VM suite covers shared behavior but does not execute React. All development roots use Strict Mode through `app/react-root.tsx`; retain explicit native listener/subscription lifecycle checks. Feature `services.ts` files constrain component access to the commands they consume. Do not deploy `.build`. Never rebuild the VM artifact while browser workers are loading fixtures. Run Playwright sequentially or use distinct ports and output directories.

For changed layout, compare desktop, 1001/1000px and 390px with sidebar pinned/unpinned; use the Sandbox Pinboard fixture. For actions, check source/Focus/Upcoming/History together. For persistence, check legacy export, reload, cross-tab, failed save and failed restore. Real Spotify sign-in/playback, physical-phone gestures and hosted access require separate release verification; mocks do not prove them.

Sandbox keeps opaque `sandbox="allow-scripts allow-forms"` frames. Never add allow-same-origin or require host CORS. `tools/isolated-preview.ts` builds the same entry as an IIFE for these frames, cached/invalidation-aware in dev. Reset loads changed source. Old direct-preview bookmarks redirect to `sandbox.html` in production. Test real frames on Vite and plain static hosting, including all catalog entries, theme/width/reset and storage isolation.

Use the [candidate publishing procedure](MIGRATION.md#publishing-a-candidate). After an approved release, verify hosted routes, assets, access and integrations. Record the current version and rollback target in MIGRATION.md and reconcile the existing Trello cards.
