# Matias HQ migration

Status: approved direction; implementation in progress. On 2026-12-02 Matías delegated technical decisions and requested migration for human readability and maintainability. Deployment still requires explicit approval.

Tracker: https://trello.com/c/xJuYg7vW

## Decision
Use React, TypeScript and Vite incrementally. Keep the existing experience, CSS, URLs, algorithms and storage contract. There is no justification for rewriting tested domain behavior or introducing a backend, state library, router, UI kit, drag library or storage migration. New code must have explicit inputs, readable formatting and small responsibility-focused modules. Merely wrapping the old application in React is not completion.

## Baseline and findings
Baseline commit: `a8589b5`. Before changes, all 83 `node:test` smoke tests passed on Node 18.18.0. No live user storage was read or changed during the audit. A real-backup restore was previously verified on November 30 according to the Trello reference; the new candidate still needs its own release checks.

The original app is static, hash-routed HTML/CSS/JavaScript with no npm dependencies or build. `dist/` originally contains editable source. Ordered classic scripts share global lexical bindings; `account.js` runs in the head and `app.js` initializes last. The latter coordinates state, validation, migrations, persistence, routes, innerHTML rendering, delegated events and timers. Feature files share logic but mix DOM rendering, mutation and domain calculations. The sidebar deliberately avoids replacement on ordinary route changes to preserve focus.

External services: Spotify PKCE/Web API/Playback SDK; Open-Meteo forecast/geocoding; NWS forecast links; outbound Obsidian, Google Calendar and Trello links; optional Google Fonts. No backend, IndexedDB, service worker or background scheduler.

## Target boundaries
- `src/app`: application startup, hash routes and shell.
- `src/components` and `src/features`: React UI, local form drafts and shared action/card components.
- `src/domain`: actions, recurrence, source ownership, layout planning and media calculations, with explicit data/date inputs.
- `src/state`: typed commands, selectors and subscriptions; one authoritative workspace.
- `src/persistence`: runtime validators, legacy migrations, v1 codec and backup handling.
- `src/integrations`: Spotify/weather lifecycles and outbound URL helpers.
- `src/compat`: temporary bridge, root mounting and teardown.
- `public/legacy`: unmigrated classic scripts, loaded in their established order.
- `src/styles` or public styles: existing CSS and tokens, unchanged in behavior.
- `tests`: existing smoke assertions, extracted domain tests, browser tests and synthetic fixtures.
- `dist`: generated static deployment output once all sources are relocated safely.

Create directories as responsibilities migrate, not as empty architecture scaffolding. Retain algorithms, validators, identifiers, CSS and behavioral tests. Adapt globals to explicit interfaces. Replace HTML-string renderers and event branches only when their corresponding React slice passes verification. Remove compatibility scaffolding last.

## State and coexistence
React reads an external store with `useSyncExternalStore`, initially wrapping the existing workspace. Snapshots are immutable and cached until values change; they are projections, not a second editable workspace. Commands own mutations and preserve existing save/error semantics. Publish logical changes independently of persistence debounce. Include undo, restore, failed saves and cross-tab replacement. Do not clone media for playback ticks. Keep ephemeral component state local and integration state in services.

One DOM owner per region. Initially the legacy shell/router/card wrappers/layout engine stay in charge, and React mounts into designated card bodies. Unmount before a legacy parent replacement, remount after, and clean up subscriptions/listeners/observers. Scope event handling so one interaction causes one command. Preserve classic script order until each dependency is explicitly imported. Keep a temporary per-slice legacy fallback for verification/rollback.

Suggested components: persistent AppShell/Sidebar/TopBar; CardBoard/CardFrame and card-specific bodies; shared ActionRow and action editor; Focus/Upcoming/History consuming the same completion commands. A pin refers to its source card but owns its placement. Do not duplicate source state. Preserve native dialogs, keyboard focus, hover/touch affordances and reduced motion.

## Storage contract
No schema change is needed. Preserve `personal-hq-v1`, workspace version 1, backup `{format: 'matias-hq-backup', version: 1, data}`, and legacy raw exports. Retain migration order, optional fields, IDs/taskKey/source references, restoreId guards, crop/media references, preferences, migration flags, slots[4]/slots[2], hidden-card positions and legacy route redirects. Keep runtime validators; TypeScript is not runtime validation.

Keep separate Spotify connection, OAuth request and music session/background/dock keys; weather cache; legacy theme/sidebar readers. Credentials remain outside backups. Keep the media preview cap. Preserve date distinctions: browser-local HQ dates, overnight routine windows, America/New_York NYC occurrences. Preserve debounce/pagehide flushing and cross-tab pending-edit handling. Ordinary failed saves retain in-memory edits; failed backup writes must not replace the active session.

Do not change the user's origin. Scheme/host/port changes separate browser storage; path changes affect Spotify redirect URIs. Tests use disposable browser contexts and synthetic fixtures. No live data reset or automatic backup restore.

## Build and deployment
Use an installed supported Node release (24.18.0 is available), pinned in `.nvmrc` and package engines, and a dependency lockfile. Run TypeScript checking separately from the Vite build. Runtime dependencies: React and React DOM. Development dependencies are limited to build/type/format tools and browser regression testing.

Never let Vite empty the original source directory: relocate sources first and preserve the baseline in Git/recovery artifacts. `npm run dev` and preview use port 4173 with strictPort; retain the established hostname and Spotify redirect. Python can still serve the built dist. Hash routes need no server rewrite. Keep `.openai/hosting.json` pointing at dist and preserve the existing Site/project/audience. Hosted editing must receive a built artifact; do not assume it runs npm. Check assets, hash refresh, Sandbox and OAuth query callbacks in candidate preview before an approved release. Never hand-edit generated dist.

## Milestones and acceptance
1. **Baseline + build foundation:** recoverable original artifact, source/output separation, supported Node, Vite, TypeScript, lockfile. Existing 83 smoke assertions pass; dev and static production builds load without changed data or URLs.
2. **Shared interface + React pilot:** typed bridge and real Notes card, first in isolated Sandbox then normal cards. Verify typing/debounce, reload, pin/source agreement, navigation, cross-tab updates, failed storage, root teardown and no duplicate handlers.
3. **Shared UI + shell:** Links/Reading, card chrome/settings, then persistent sidebar/navigation. Preserve focus, routes, appearance and grouped undo. Verify each slice independently.
4. **Action system:** shared action row/editor, Routines, Focus, Upcoming and History. Preserve source identity, movement, recurrence, overnight reset, completion and snapshots across all views.
5. **Remaining features:** Galleries/crops, People, NYC, board measurement/drag adapter, weather and Music. Preserve layout plans, touch/cancel, media round trips, request cancellation, single SDK initialization and playback/session continuity.
6. **Parity and cleanup:** migrate remaining renderers/globals; remove obsolete compatibility code only after equivalent tests run against the new path. Audit production output and runtime performance; update README/AGENTS and rehearse rollback.
7. **Release:** explicit deployment approval, existing hosting destination, live integration and data verification. Not complete until hosted checks pass.

## Verification and rollback
Keep the existing smoke tests throughout; their classic-script VM harness alone cannot validate React/ESM. Add direct module tests as logic is extracted and focused browser tests for the real built application. Test current/legacy backup round trips, idempotent migrations, quota/restore failures, reload, cross-tab edits and undo. Test source/Focus/Upcoming/History together, local/NYC dates and overnight routines. Test wide/compact/390px layouts, sidebar pinned/unpinned, 1001/1000px boundary, drag preview=commit, Escape, touch scrolling, hidden cards, gallery crops, keyboard/dialog focus and Sandbox isolation. Mock network failures and separately verify Spotify sign-in/playback before release.

Keep the baseline commit and last verified static artifact. Roll back a slice through its compatibility switch or restore the prior artifact to the same origin. Verify the previous build can read candidate-written data; preserve schema compatibility so rollback normally keeps recent edits. Restoring an older data backup is a separate recovery action that may lose recent work. Never automatically restore user data during code rollback.

Main risks: mixed DOM ownership; missed mutable-state notifications; migration/validation drift; pre-commit layout measurements; duplicate timers/SDK initialization under remount/HMR; origin changes; and tests that pass only on the legacy path. Each milestone must explicitly check its corresponding boundary.

## Implementation checkpoint — December 2, 2026
Implemented locally: build/type/format foundation; React Notes, Links and Reading bodies; headers/title/options for all regular source-card types and scheduled routines; and existing-card settings controls for all eight regular card types. Editable sources are root index.html, src and public; dist is generated and ignored. CSS, dependencies and v1 storage are unchanged by the feature slices.

The bridge projects immutable cached card snapshots and checks explicit source/pin commands. `src/domain/cards.ts` covers migrated card-facing fields, not a replacement workspace schema. Link presentation is a pure typed module; native link editing remains shared in `link-editor.js`. Reading projects selected-item presentation fields without cloning full reading text; `spanish-reading.js` retains progress, native editors, routine integration and legacy migration. Headers coordinate one React/vanilla title session, preserve composition/cancel, flush before unmount/page exit and guard restoreId. `card-controls.js` retains source/pin opener identity across React unmount for focus and width help. Task progress uses one shared `taskCardProgress` projection over existing recurrence/completion helpers. Gallery add commands resolve source, pin and shared-gallery identity before opening the native editor; title edits also update still-vanilla empty Gallery labels. Scheduled routines use an explicit header variant and schedule command. Fixed Today’s Focus, Coming up and NYC headers remain feature-owned.

`src/features/card-settings/CardSettings.tsx` now owns existing-card settings controls for all regular card types, including heading/footer action portals. `src/state/card-settings.ts` defines an immutable opening projection and explicit session commands. `card-settings.js` adapts them to the existing `liveCardEditor` transaction, validation, source operations and grouped undo. `mount-settings.tsx` gives the dialog a separate lifecycle: board refreshes must not unmount its controls. Dialog replacement, close and HMR dispose the root; stale sessions reject commands. Preserve native title change timing rather than saving every keystroke. Compact and width capabilities use the existing helpers, so unsupported controls remain absent. Both renderers share the existing source-move operations through `moveCardFromSettings`; moving a pin updates its saved opener identity before dialog close so focus follows the moved source, including ID collisions. Task moves retain taskKey, Focus identity and completion History; Favorites moves retain tracks, pins and layout slots. `RoutineSettings`, `GallerySettings` and `UpcomingSettings` separate feature controls. Scheduling and filter saves share existing validation/change helpers with native editors. Gallery previews use the existing crop/frame selectors; linked Gallery removal retains its confirmation and dependents. Commands copy caller-owned schedule/filter objects before storing them. The native dialog shell, new-card creation, standalone Dashboard schedule/Coming up filter dialogs, link/reading/photo editors, outer panels and layout remain legacy. `?hq-legacy=1` retains the full migrated-slice comparison/rollback path.

Verified:
- 113 logic tests: 83 original, 28 bridge/session checks and 2 direct TypeScript presentation checks. Strict typecheck, production build and formatting pass.
- All 87 production Chrome checks pass in the full run. Coverage includes editing/reload, source/pin/People/Pinboard ownership, title sessions, native editor handoff, reorder/Escape, cross-tab updates, quota failures/export, backup restore/failure, Reading progress/routine integration and Sandbox isolation.
- Header checks additionally cover task completion/progress across pins and tabs, People/Pinboard differences, pinned Gallery additions, Compact controls/native settings undo, empty Gallery labels, Favorites/Upcoming titles and routine scheduling/focus. One original smoke assertion now allows mounting attributes while retaining its original structure/behavior checks.
- Settings checks cover immediate saves, retained focus/disclosures, grouped undo preserving later contents, tabs, width help, icons/media, pinning, Dashboard moves, confirmed removal, restore during confirmation, native editor replacement, Escape cleanup and English/Spanish management. New checks cover invalid/overnight routine windows, schedule/pin/note undo, Gallery single/multiple/empty previews and crop preservation, Add photo handoff, linked Gallery confirmation/removal, Upcoming final-source protection, focus/scopes/ranges, reload and independent Pinboard filters. Unit checks include invalid commands, immutable projections, copied command inputs, stale sessions and renderer disposal/fallback.
- Notes/Links/Reading settings, including expanded Compact/icon controls, and Task/Favorites/Routine/Gallery/Upcoming settings match original baseline geometry at 1440, 1001, 1000 and 390 px with both sidebar preferences. Expanded source-card and scheduled-routine headers also match the untouched original artifact at these widths/sidebar states. Earlier body comparisons remain verified. Settled reduced-motion frames used; desktop/mobile screenshots inspected.
- Three Routine/Gallery/Upcoming flows and the earlier three Task/Favorites settings flows pass under both Python static serving and the existing Vite localhost server using disposable contexts; the earlier five settings and three task/Gallery/routine header flows remain verified. The existing dev server was not stopped or reconfigured. Candidate header/settings edits, including all regular card settings and source moves, → original baseline → candidate preserve all synthetic workspace fields and subsequent edits.

Next: persistent sidebar/navigation. Fixed feature headers migrate alongside their owning views. Add-card and native feature editors remain independent slices. Grow full workspace/domain/persistence contracts as responsibilities move. Action views, remaining features/integrations, board lifecycle and legacy-global cleanup remain unfinished. Keep the Trello shared-UI card active until that broader scope is verified.

Recovery checkpoints: original `a8589b5`, foundation/Notes `0a583e3`, Links `91eb68a`, Reading `2834077`, initial shared headers `dbdc152`, Notes/Links/Reading settings `4085d44`, remaining source-card headers `299f07d`, Task/Favorites settings `257bd52`; `.migration/baseline-a8589b5.tar` remains a local ignored recovery artifact. No regular browser profile or live user data was modified. Nothing deployed. The retained intermittent Vite-dev ResizeObserver warning remains a layout-audit item. Real Spotify sign-in/playback, physical-phone gestures and hosted candidate verification remain release gates.

## Sources
Repository AGENTS.md, README.md, PROJECT.md and implementation; Trello development reference https://trello.com/c/HXSqkQco and playbook https://trello.com/c/0fTIN1kK. React incremental integration: https://react.dev/learn/add-react-to-an-existing-project ; external store contracts: https://react.dev/reference/react/useSyncExternalStore ; Vite build/type behavior: https://vite.dev/guide/features.html ; static deployment: https://vite.dev/guide/static-deploy.html .
