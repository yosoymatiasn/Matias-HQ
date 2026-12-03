# Matias HQ migration

Status: functional migration and approved architecture cleanup verified; Site version 50 saved without deployment; publication approval and live release checks pending. On 2026-12-02 Matías delegated technical decisions and requested migration for human readability and maintainability. Deployment still requires explicit approval.

Tracker: https://trello.com/c/xJuYg7vW

Saved candidate: **Site version 50**, source `36d2a13a94d32b57e79cab7f0261165310cbd4b7`, version ID `appgprj_6b0c5e605d908191b4cbaaa10420c11a~appgver_a531d7bbfcc08191bd76a4626d701d6b`. This archive-backed version includes the approved architecture cleanup and is saved without deployment; owner-private v48 remains live. V49 is the pre-cleanup reference. Both migration Trello cards remain in Verify until publication/live checks are resolved. Subsequent documentation-only commits record this candidate without changing its tested application artifact. Archive: `../react-cleanup-candidate.tgz`, 11 files, all static assets byte-for-byte equal to the tested build; no source/tests/macOS metadata. Sites content hash: `sha256:e98aa677fd46471026bad7e9eeb8b815024bcbd032a76179c29cbf1eb39c24e8`.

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
- `src/compat`: typed adapters between React and retained controllers, root mounting and teardown; development comparison support.
- `src/runtime`: retained tested JavaScript algorithms/services/controllers as explicit ES modules. Comparison UI is gated out of normal production.
- `src/styles` or public styles: existing CSS and tokens, unchanged in behavior.
- `tests`: existing smoke assertions, extracted domain tests, browser tests and synthetic fixtures.
- `dist`: generated static deployment output once all sources are relocated safely.

Create directories as responsibilities migrate, not as empty architecture scaffolding. Retain algorithms, validators, identifiers, CSS and behavioral tests. Adapt globals to explicit interfaces. Replace HTML-string renderers and event branches only when their corresponding React slice passes verification. Remove compatibility scaffolding last.

## State and coexistence
React reads an external store with `useSyncExternalStore`, initially wrapping the existing workspace. Snapshots are immutable and cached until values change; they are projections, not a second editable workspace. Commands own mutations and preserve existing save/error semantics. Publish logical changes independently of persistence debounce. Include undo, restore, failed saves and cross-tab replacement. Do not clone media for playback ticks. Keep ephemeral component state local and integration state in services.

One DOM owner per region. Initially the legacy shell/router/card wrappers/layout engine stay in charge, and React mounts into designated card bodies. Unmount before a legacy parent replacement, remount after, and clean up subscriptions/listeners/observers. Scope event handling so one interaction causes one command. Preserve classic script order until each dependency is explicitly imported. Keep per-slice legacy comparison during verification; production rollback uses the previous verified artifact.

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

Keep the baseline commit and last verified static artifact. Compare slices through development/test switches; roll back production by restoring the prior artifact to the same origin. Verify the previous build can read candidate-written data; preserve schema compatibility so rollback normally keeps recent edits. Restoring an older data backup is a separate recovery action that may lose recent work. Never automatically restore user data during code rollback.

Main risks: mixed DOM ownership; missed mutable-state notifications; migration/validation drift; pre-commit layout measurements; duplicate timers/SDK initialization under remount/HMR; origin changes; and tests that pass only on the legacy path. Each milestone must explicitly check its corresponding boundary.

## Current implementation

Milestones 1–6 are implemented and verified locally. Milestone 7 remains: publication approval and live release checks. The existing owner-private Site remains version 48.

- **Build/startup:** Vite generates `dist`, with React/React DOM as the only runtime dependencies. Runtime modules use explicit imports. Startup initializes services, attaches React, renders the first page directly and then opens Sandbox dialogs. Tests assert zero native `#main` writes on normal startup. TypeScript checks the new feature/state/domain/persistence code and the explicit runtime bridge; retained JavaScript is not falsely described as wholly TypeScript.
- **UI:** All current card bodies, headers/settings, action/Focus/Upcoming views, History, Gallery/media/crop dialogs, People, NYC, Search, Weather/Music controls, Task Notes, Appearance, Areas and Dev use typed React components. `AppPage`, `CardBoard` and `NycPage` compose full pages/frames. `HistoryView` now composes the complete History dialog directly with one root, preserving dated log drafts and field identity on marker/check-in updates. Separate editor roots preserve drafts across board saves; sidebar remains mounted for keyboard focus.
- **State/persistence:** One workspace; cached immutable projections feed `useSyncExternalStore`, local drafts stay in components, integration subscriptions stay separate. Typed calendar/recurrence, greeting, v1 codec, inline-edit queue, persisted shapes, validation, defaults/preferences, backup preparation and ordered migrations are extracted. Feature algorithms remain shared. No additional state library or schema migration is warranted.
- **Retained boundaries:** Native hash routing, dialog show/close transactions, grid measurement, drag control and Spotify/weather services remain explicit JavaScript. The typed bridge is the adapter to these controllers. Comparison source remains useful for dev/test parity; normal production excludes comparison editors, page fallback and UI-restoration bodies. `?hq-legacy=1` is dev/test-only. Isolated Sandbox previews retain native hosts around the same React components and an imperative iframe inspector. These are intentional, tested boundaries; rewriting those controllers adds risk without advancing the requested UI/readability migration.
- **Integration lifecycle:** Spotify retains one SDK request and one player across routes/renders; concurrent connects share it and cancelled pending requests cannot create a late player. Weather retains request/cache ownership and rejects late closed-dialog updates. Service initialization is idempotent and independent of React root replacement. Real account playback remains a release check.
- **Hosting/performance:** Opaque Sandbox frames use generated `sandbox.html` and a hashed classic script from the same entry, preserving isolation without host CORS requirements. Old direct preview bookmarks redirect there. Normal production chunks are approximately 367 kB application/services, 158 kB UI and 218 kB React (about 221 kB gzip total); each is below the default chunk advisory. React can remain cached across app edits. The isolated preview bundle is loaded only for previews. Storage, origin and audience are unchanged. Cleanup adds development-only Hooks lint tooling and formats/scopes CSS; React and React DOM remain the only runtime dependencies.

Pre-cleanup v49 verification: all 268 logic checks, 445 browser checks, 11 clean-production checks and 35 affected Vite-development checks pass; typecheck/build/format pass. Original comparisons pass 48 whole-board, 56 NYC and 40 History layout/focus states across four widths/both sidebar preferences. Three History renderer-switch cycles retain drafts/selection/check-ins. All 577 valid/malformed/legacy workspace cases match original acceptance and exception behavior; typed writes preserve unknown fields through original round trips and later edits.

The production suite checks desktop/mobile startup, editor families, History persistence, legacy raw imports/unknown fields, failed restore without active-data replacement, old preview bookmarks and all 36 actual opaque iframe samples. The repeatable ResizeObserver audit previously improved from 23 warnings to zero. Existing browser tests cover failed storage, grouped Undo, cross-tab edits, source/pin identity, dates, keyboard/touch and layout.

A real disposable-browser rollback rehearsal passed: candidate-written data → original v48 → edits in v48 → React again, preserving unknown fields. No backup restoration was needed. Plain Python hosting under a path prefix passed assets, hash routes, OAuth-query startup and real Sandbox frames, with no missing assets, test globals or page errors. Final 1440/390px screenshots were inspected. All tests use synthetic data, never the user's regular profile.

## Pre-cleanup architecture audit — 2026-12-03

This is the historical audit of v49; the approved cleanup below addresses its findings. A focused source review of all 38 React effect/layout-effect sites, store subscriptions, renderer lifecycle, component boundaries and retained native listeners qualifies “complete” above: functional migration/parity is complete; it does not mean all legacy architectural debt is removed. No application changes or new browser test run were made for this review. Prior test totals remain the candidate's behavioral evidence, not proof of architectural cleanliness.

- **Effects:** No cascading effect-driven state pipeline was identified. Most effects handle focus, native form registration or subscriptions; inspected listener effects remove their handlers, and bridge subscriptions detach. DevPanel's board-editor reset uses a revision-triggered effect that reads additional props; ActionText's focus effect also omits values from dependencies. These are transition-oriented designs, not demonstrated stale-closure bugs, but should be made explicit. There is no automated React Hooks lint check in the current scripts.
- **State:** One authoritative workspace with cached projections and `useSyncExternalStore`; local drafts and integration state have separate lifetimes. No competing editable workspace was found. The broad HqBridge object is passed through several component layers. Prefer narrower feature command interfaces; no new state library is justified by this review.
- **CSS/listeners:** Global CSS, including broad element selectors and densely packed legacy rules, remains a readability/collision risk. Existing native account/tab handlers skip React-owned regions; their initializers are guarded, React handlers clean up, and bridge detach callbacks protect newer registrations. This source review found no specific duplicate-listener defect, but does not establish that every runtime listener is leak-free.
- **Imperative ownership:** Native focus, measurement, dialogs, drag and external services are reasonable boundaries. More substantial debt remains in `compat/mount-page.tsx` and `runtime/react-bridge.js`: a full render unmounts/recreates the main React root and transfers drafts/disclosures/focus through DOM queries. Some editor fields and disclosures are also synchronized imperatively. This works under existing parity coverage, but increases the cost of future changes and is not a fully declarative page lifecycle.
- **Size:** The largest React files are DevPanel (332 lines) and CardSettings (282), with several responsibilities already extracted. The greater concentration is retained `runtime/react-bridge.js` (1,545 lines) and `runtime/app.js` (1,315). Their size alone is not a defect; their cross-feature coordination is the stronger reason to split them.

Recommended bounded follow-up, in order: (1) retain the main root across ordinary page updates and replace DOM draft transfer with explicit state while preserving existing reset/focus semantics; (2) split renderer registrations/feature commands out of the central bridge and narrow consumer contracts; (3) clarify the transition-only effects and add a proportionate hook-dependency check; (4) format and organize existing CSS, scoping selectors incrementally under visual parity checks. Keep native service/browser boundaries where warranted. Do not add a state framework or redesign features. Verify each change with affected draft/focus, cross-tab, dialog, lifecycle and visual checks before moving on. These are maintainability follow-ups; this audit did not establish a new release-blocking functional regression.

Saved v49 remains unchanged and undeployed. Any application follow-up requires a newly verified candidate; do not imply v49 includes it.

## Approved architecture cleanup

Approved by Matías on 2026-12-03. Continue autonomously through independently verified checkpoints; publication remains a separate approval. Saved v49 is the pre-cleanup reference, not the next release candidate.

| Milestone | Acceptance | Status |
| --- | --- | --- |
| 1. Lifecycle safeguards | Hooks lint; explicit draft/reset matrix; repeat mount/dispose checks | Verified |
| 2. Page lifecycle boundary | Separate page ownership coordination before changing render behavior | Verified |
| 3. Persistent React pages | Stable page/card identity; explicit drafts; no ordinary-update DOM reconstruction/transfer | Verified |
| 4. Feature state/effects | Clear transitions/dependencies; editor save/cancel/validation/focus/undo parity | Verified |
| 5. Focused controllers | Feature command/renderer modules and narrow consumers; one workspace | Verified |
| 6. Readable CSS | Format, preserve cascade order, then scope risky selectors with visual parity | Verified |
| 7. Acceptance review | Full regression, architecture review, current docs/tracker, newly verified candidate | Verified; v50 saved |

Checkpoint 6a: all three stylesheets are formatted without reordering rules. Browser CSSOM comparison confirms 1,265 application, 14 theme and 27 Sandbox rules remain equivalent after insignificant whitespace/numeric normalization; quoted strings are preserved. A separate checkpoint scopes 32 shell/layout selectors with zero-specificity `:where` constraints. All 32 match exactly the same elements across 80 page/viewport/sidebar/theme states (Dashboard, Pinboard, NYC, People and History; 1440/1001/1000/390px; both sidebar states and light/dark). Declarations and cascade order are unchanged. Paired screenshots were also inspected; exact image comparison was not used as an acceptance gate because asynchronous board measurements and backdrop raster rounding made it nondeterministic. Global typography/form primitives remain intentional. Stylesheet query versions and formatting checks include all three CSS files.

Checkpoint 5: 33 focused `runtime/bridges/` adapters own feature sessions, cleanup and card projection caches. The bridge assembly is 471 lines (previously 1,545); the workspace/app module is 801 lines (previously 1,315), with page rendering, task views, editor routing and browser feedback separated. Feature service types compose only consumed commands/child contracts. All 268 logic and 448 browser checks pass; Hooks lint/typecheck pass. TypeScript now rejects unused bindings/parameters. Data schema and service ownership are unchanged.

Checkpoint 4: Dev capture/notes/Done disclosure are controlled React state; DevNote and DevBoardForm have separate responsibilities. Page menus share a cleaned-up listener hook with declarative open state. Strict Mode affected run passed 28 checks and exposed Dev blank-note recovery against a deliberately frozen controller snapshot; corrected to read committed text on blur, then all 8 Dev checks passed. Hooks lint/typecheck pass. Native form submission, validation, focus and measurement remain explicit browser boundaries.

Checkpoint 3: main React root persists across ordinary page transactions; explicit page/workspace identities reset the right subtrees. Full-refresh draft resets use a scoped React context; ordinary store notifications do not reset drafts. Native adoption/disposal alone retains DOM transfer helpers. Sandbox explicitly releases React ownership before writing its host. A new test proves card DOM identity survives full renders and changes on workspace restore. Broad run: 447 passed, one Focus disclosure regression found and fixed; all 21 affected Focus/menu/lifecycle checks then pass. The final full-suite rerun below passes.

Checkpoint 2: page ownership coordination is extracted into `app/page-controller.ts`; 268 logic and 8 affected browser checks pass, plus lint/typecheck.

Checkpoint 1: Hooks lint/typecheck pass; 119 affected built-browser checks and 25 Vite-development checks pass with Strict Mode enabled for every development root. Added repeated-navigation listener/subscription stability checks. The baseline confirms ordinary note updates retain an Add draft, but an explicit full render clears it; preserve that distinction. Dev board editing now has a keyed opening boundary rather than an omitted-dependency reset effect. The TypeScript ESLint package does not support the pinned TS 7 compiler, so the Hooks-only check uses Babel syntax parsing without changing the compiler.

Draft/reset matrix: ordinary source updates preserve intended input drafts, selections and focus; source/pin placements have distinct UI identity but shared persisted source; route/tab changes reset only the fields that currently reset; moving/deleting cards cannot redirect a pending edit; normal cross-tab updates retain pending inline edits, while workspace restore invalidates stale sessions; dialog roots retain their established close/reopen and board-save behavior; HMR transfers drafts only at the renderer boundary. Characterize exact per-feature behavior before changing lifecycle assumptions. Keep native Sandbox ownership explicit when it replaces the main container.

Each checkpoint changes one responsibility, runs affected checks, and records evidence here. Use existing browser/logic suites, adding tests only for meaningful gaps. Keep file moves, behavioral refactors and CSS changes separate. Roll back a failed checkpoint in code, never by restoring older user data. Scope: persistent page root, focused feature contracts/controllers, explicit effects/listener lifecycle, readable CSS and documented native boundaries. No new state framework, redesign, storage schema/origin changes or unrelated features.

## Cleanup acceptance review

- **Effects:** Hooks rules and dependency lint pass. Transition-only resets are explicit; no cascading derived-state effect pipeline was identified. Development roots exercise cleanup with Strict Mode.
- **State:** One workspace remains authoritative. Feature `services.ts` contracts narrow command access; immutable projections and local drafts have separate ownership. `PageRefresh` is a scoped reset signal, not a second application store. The aggregate bridge remains only at composition/adaptation boundaries.
- **CSS and listeners:** Styles are formatted without cascade reordering; 32 broad shell selectors are scoped without added specificity. Shared typography/forms remain global intentionally. Repeated route/Sandbox cycles test global listener and workspace subscription stability; this does not claim an exhaustive proof for every possible browser event.
- **DOM ownership:** Ordinary page updates reconcile a persistent root. Native draft transfer is limited to adoption/disposal. Dev drafts and page menus are declarative. Native dialog lifecycle, focus, layout/drag measurement, file-input clearing, uncontrolled form resets and validation disclosure/focus remain bounded imperative operations; none is a second renderer for the React page.
- **Component/controller boundaries:** DevNote and DevBoardForm are extracted; DevPanel is 218 lines. Thirty-three feature adapters own sessions, renderers and caches. Workspace, page rendering, task views, editor routing and feedback have separate modules. Retained JavaScript algorithms/services are deliberate; language conversion alone would not improve their behavior.

Final acceptance passes: 268 logic checks, 448 built-browser checks, 43 Vite-development checks under Strict Mode, and 11 clean-production checks, plus lint/typecheck/build/format. The final account-menu close action uses the shared React state handler; its affected development suite and clean production pass. The same-origin code rollback rehearsal preserves candidate edits through original v48 and v48 edits back into React, including unknown fields. Plain static path-prefix assets/hash routing/OAuth-query startup and actual opaque Sandbox frames pass without test globals, missing assets or page errors. Settled 1440/390px screenshots were inspected. No redesign, new state framework, backend, storage migration or origin change was introduced.

## Release sequence

1. Local regression, documentation consolidation and rollback rehearsal are complete. Keep the original static artifact and hosted v48 available for rollback. The migration Trello card records the exact candidate source/version produced by packaging.
2. Candidate v50 is packaged, archive-verified and saved. Obtain explicit publication approval, preserving the existing owner-only audience and URL. Deploy the exact saved version above; do not rebuild or create another version solely to publish it. V49 remains the pre-cleanup reference.
3. After approved publication, verify hosted assets/hash navigation/access and the user's existing data. Verify real Spotify sign-in/playback and physical-phone gestures; synthetic tests do not prove those. Mark the migration released only after these checks are resolved.

## Recovery and retained findings

Original baseline: `a8589b5`. Major architecture checkpoints: explicit modules `f5ffefb`, typed recurrence/storage/edit queue `5d6270a`, composed boards `307f0f0`, direct main pages `e6f821c`, NYC page `2c7f189`, typed workspace `5a46dbd`. Earlier feature checkpoints remain in Git. `.migration/baseline-a8589b5.tar` is a local ignored recovery artifact. No regular browser profile or live user data has been modified.

Keep these findings distinct from migration regressions: a pending Undo takes precedence over the failed-storage toast; existing CSS overrides the hidden unsupported-origin Music Copy button. Search's first Escape clears a nonempty query without closing the modal; background editing tests must close it before navigating. A previously inert NYC Remove category footer was fixed in its editor checkpoint; both renderers now share the guarded removal transaction.

Real Spotify sign-in/playback, physical-phone gestures and hosted candidate verification remain release gates. Automated tests use synthetic workspaces and mocked/blocked network, not the user's credentials or personal data.

## Sources
Repository AGENTS.md, README.md, PROJECT.md and implementation; Trello development reference https://trello.com/c/HXSqkQco and playbook https://trello.com/c/0fTIN1kK. React incremental integration: https://react.dev/learn/add-react-to-an-existing-project ; external store contracts: https://react.dev/reference/react/useSyncExternalStore ; Vite build/type behavior: https://vite.dev/guide/features.html ; static deployment: https://vite.dev/guide/static-deploy.html .
