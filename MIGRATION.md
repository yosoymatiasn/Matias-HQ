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
Implemented locally: build/type/format foundation, React Notes, React Links, React Reading and their shared headers/title/options controls. Editable sources are root index.html, src and public; dist is generated and ignored. Node 24.18.0 and locked dependencies are unchanged. CSS and v1 storage are unchanged.

Notes, Links and Reading use immutable cached snapshots from the same workspace. `src/domain/cards.ts` defines the migrated card/source fields, not a replacement whole-workspace schema. TypeScript checks the compatibility bridge against narrow legacy declarations. `mount-cards.tsx` owns root lifecycle. Link presentation is a pure typed module; link visuals and the Add control are separate components. The existing native link editor is extracted to `public/legacy/link-editor.js`, with explicit source commands shared by both renderers. Reading projects only its selected item and presentation fields, with cached localized labels; full reading text remains in the source workspace. `readingCardAction` preserves rotation, stale-item checks and focus return for both renderers. Reading editors, selection/read-progress rules, routine integration and offset migration remain shared in `spanish-reading.js`. Shared `CardHeader.tsx` now owns titles, optional source links/icons and options for Notes/Links/Reading. A single edit-session coordinator commits before unmount/page exit, supports Enter/Escape/composition and rejects drafts from a replaced workspace. `card-controls.js` resolves commands by source/pin; a WeakMap retains settings-opener identity across React unmount so native focus return and width help remain correct. Outer panels, settings forms, layout and other dialogs remain legacy. React owns favicon error handling within its roots. `?hq-legacy=1` retains the comparison/rollback path.

Verified:
- 99 logic tests: 83 original, 14 bridge/ownership checks, 2 direct TypeScript link-presentation checks; strict typecheck, production build and formatting pass.
- 46 production Chrome tests pass (45 in the full run plus the final mixed-title/composition regression): Notes plus Links editing/add/delete/undo, unsafe address rejection, keyboard Add focus return, Area/pin/Pinboard/People ownership, Compact/Tiles/title settings, real pointer reorder/Escape, cross-tab updates, favicon failure, storage failure/export, legacy raw restore/failure and Sandbox isolation. Reading adds rotation-once/focus, source/pin agreement, text/external/Obsidian links, English/Spanish labels, add/edit/delete/undo, linked-routine completion/uncheck and read-progress persistence. Header checks add title commit/cancel/empty state, route/page-exit flushing, mixed React/legacy editors, composition, cross-tab/restore guards, pin settings/focus/undo, source identity, header icons and failed saves.
- Links, Reading and shared headers match the untouched original baseline's geometry at 1440, 1001, 1000 and 390 px with both sidebar preferences; candidate legacy/React comparisons also pass. Layout comparisons use settled reduced-motion frames. Desktop/mobile screenshots inspected.
- Links edit/reload, Reading rotation/focus, Sandbox and header title/settings-focus tests pass under Vite dev and Python static serving. Reading and header dev checks used the already-running localhost server with disposable browser contexts; it was not stopped or reconfigured. Candidate → original baseline → candidate synthetic-data round trip preserves all workspace fields and subsequent edits.

Next: native settings forms and remaining card headers, then persistent navigation. Notes/Links/Reading bodies and shared headers are complete locally; native editors still migrate as independent slices. Full workspace/domain/persistence contracts grow with each migrated responsibility. Action views, remaining features/integrations, board lifecycle and removal of legacy globals remain unfinished. Keep the current Trello shared-UI card active until that broader scope is verified.

Recovery: original baseline `a8589b5` and foundation/Notes commit `0a583e3` and Links checkpoint `91eb68a` and Reading checkpoint `2834077` remain in Git; `.migration/baseline-a8589b5.tar` is a local ignored recovery copy. No regular browser profile or live user data was modified. Nothing deployed. The retained observer-driven UI still emits an intermittent ResizeObserver notification warning under Vite dev; functional tests pass, but observer lifecycle remains an explicit layout-audit item. Real Spotify sign-in/playback, physical-phone gestures and hosted candidate verification remain release gates.

## Sources
Repository AGENTS.md, README.md, PROJECT.md and implementation; Trello development reference https://trello.com/c/HXSqkQco and playbook https://trello.com/c/0fTIN1kK. React incremental integration: https://react.dev/learn/add-react-to-an-existing-project ; external store contracts: https://react.dev/reference/react/useSyncExternalStore ; Vite build/type behavior: https://vite.dev/guide/features.html ; static deployment: https://vite.dev/guide/static-deploy.html .
