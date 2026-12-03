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
- `src/runtime`: retained JavaScript converted to explicit ES modules; mixed domain/UI responsibilities and fallback renderers are still being extracted.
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

## Current implementation

Milestones 1–4 are implemented locally. Feature UI in milestone 5 is implemented; integration lifecycle review remains. Milestone 6 is in progress. Milestone 7 has not started; nothing has been deployed.

- **Build and modules:** Vite generates `dist`; React/React DOM are the only runtime dependencies. Retained JavaScript uses explicit ES imports, not shared classic-script globals. `src/app/start-runtime.ts` preserves idempotent startup order. Normal dev/production expose only the temporary `hqBridge` compatibility API and intentional Spotify callbacks. Test-only bindings live in `.build/browser`, never the deployable artifact.
- **React UI:** All eight regular card bodies, headers/settings, source/Focus/Upcoming action views, History, Gallery/media/crop dialogs, People, NYC, Search, Weather dialogs, Music settings/dock/Favorites, Task Notes, Appearance, Areas/Manage Areas, confirmation and Dev controls use typed React components. Sidebar remains mounted independently to preserve navigation focus. Separate dialog roots preserve drafts across board saves.
- **Page composition:** `AppPage` directly composes Dashboard, Areas/tabs, People, Pinboard and Around NYC from immutable projections, without generating native page/card HTML first. `CardBoard` owns frames and composes existing feature components. `NycPage` retains partial result refreshes, archive disclosure and synchronous command focus. The native hash router, dialog shells, grid measurement and drag controller remain shared. The isolated Sandbox inspector retains its controller and previews production components.
- **State/domain/persistence:** One authoritative workspace; cached immutable projections feed `useSyncExternalStore`, and commands retain save/error/undo/restore guards. Local drafts are component state. Typed calendar/recurrence, dashboard greeting, v1 storage codec and inline-edit queue are extracted. Typed persisted workspace contracts, validation, defaults/preferences, legacy starters, backup preparation and migration sequencing now live in `src/persistence`; feature algorithms remain shared. `src/domain/area-groups.ts` owns group defaults and legacy assignment. Interfaces document accepted historical shapes without claiming unchecked fields were validated. No state library or schema change is needed.
- **Lifecycle:** Unmount before DOM replacement, mount before layout measurement, reconnect layout observers after frame replacement, and flush pending edits. Preserve source/pin identity, taskKey, Completed state, Coming up disclosures, Add/note drafts, caret and semantic focus. Dispose feature adapters before the page adapter. Partial NYC refreshes preserve the top bar and archive; native comparison teardown preserves current disclosure/focus.

Latest verification: 268 logic checks, all 441 browser checks and five clean-production checks pass; typecheck/build/format pass. The Sandbox and grid lifecycle checks pass in Vite dev (22 affected checks, then four including the full catalog). All 36 actual iframe previews boot; editing/reset, theme, width, duplication, removal and storage isolation are tested. Original layout comparison passes 48 whole-board states and 56 NYC states across four widths/both sidebar preferences.

The opaque-frame ESM regression is fixed by generating a classic-script preview from the same React source (`tools/isolated-preview.ts`), without changing iframe permissions, CORS requirements or application dependencies. The grid observer fix coalesces size-triggered measurements into animation frames, cancels stale queued work and retains synchronous initial layout; the same route/resize audit goes from 23 warnings to zero.

Persistence verification matches 577 accepted/malformed/legacy inputs against the original, including exception behavior. Candidate writes and unknown data survive original-build round trips and subsequent edits. Durable tests cover read-only validation, unchecked historical fields, group assignment and idempotent backup preparation. Browser import retains write-before-switch and failure recovery. One Node test worker crashed with SIGSEGV during verification; all 166 bridge checks passed in isolation and the full 268-check rerun passed.

## Remaining order

1. Finish integration/timer ownership review and app startup cleanup. Retain the isolated Sandbox inspector’s imperative iframe controller where it provides clear value. Preserve one Spotify player and existing request cancellation/cache behavior.
2. Remove obsolete native rendering and temporary compatibility paths after equivalent coverage; keep rollback through a verified previous artifact. Review production chunks and performance after removal. Consolidate current technical documentation rather than retaining a per-slice narrative.
3. Run final logic/browser/clean-production/static-hosting checks, backup/rollback rehearsal and accessibility/layout audit. Prepare the existing hosted candidate for explicit deployment approval, then verify hosted routing, assets, access, data and integrations.

## Recovery and retained findings

Original baseline: `a8589b5`. Major architecture checkpoints: explicit modules `f5ffefb`, typed recurrence/storage/edit queue `5d6270a`, composed boards `307f0f0`, direct main pages `e6f821c`, NYC page `2c7f189`, typed workspace `5a46dbd`. Earlier feature checkpoints remain in Git. `.migration/baseline-a8589b5.tar` is a local ignored recovery artifact. No regular browser profile or live user data has been modified.

Keep these findings distinct from migration regressions: a pending Undo takes precedence over the failed-storage toast; existing CSS overrides the hidden unsupported-origin Music Copy button; the combined production chunk exceeds Vite's advisory and needs review after fallback cleanup. Search's first Escape clears a nonempty query without closing the modal; background editing tests must close it before navigating. A previously inert NYC Remove category footer was fixed in its editor checkpoint; both renderers now share the guarded removal transaction.

Real Spotify sign-in/playback, physical-phone gestures and hosted candidate verification remain release gates. Automated tests use synthetic workspaces and mocked/blocked network, not the user's credentials or personal data.

## Sources
Repository AGENTS.md, README.md, PROJECT.md and implementation; Trello development reference https://trello.com/c/HXSqkQco and playbook https://trello.com/c/0fTIN1kK. React incremental integration: https://react.dev/learn/add-react-to-an-existing-project ; external store contracts: https://react.dev/reference/react/useSyncExternalStore ; Vite build/type behavior: https://vite.dev/guide/features.html ; static deployment: https://vite.dev/guide/static-deploy.html .
