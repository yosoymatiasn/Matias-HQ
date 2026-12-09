# Private workspace sync plan

**Status.** Sync is opt-in. The default build uses browser-local storage. The configured sync app has been verified with local Supabase. Use the [Mac–iPhone sync card](https://trello.com/c/QcltEMM9) for priorities and the [mobile release card](https://trello.com/c/C9xrpm6H) for physical iPhone acceptance. The private pilot is live with its own hosted database. Matías confirmed phone conflict review in v4 and saw task title and deletion updates on the other device after refresh in v5. Matías confirmed the v6 foreground check on iPhone and reported a scroll reset, which v7 addresses. Owner-authorized sync is also live on everyday HQ. The first production upload is confirmed. Cross-device acceptance remains on the [live workspace acceptance card](https://trello.com/c/44M2Xy4t). Off-device JSON backups can meet a recovery-only need.

## Local baseline and prototype

- **Backup baseline.** A sample v1 export, restore and re-export preserved the Area and task IDs, embedded media previews, and unknown extension fields. Export sizes were 9,622 bytes for the normal fixture, 192,407 bytes for a year of daily entries, and 1,582,857 bytes for 12 synthetic photo previews. The photo sizes model encoded transfers. Real photo size and mobile timing belong to the hosted pilot. [Baseline tests](tests/workspace-sync-baseline.test.ts)
- **Local saves.** Startup can write after migrations. Task completion updates its source, Focus and History together. In-place edits use a 300 ms idle queue. Sidebar preferences and task playback bookmarks can also save the workspace. Use those paths when measuring write frequency and prefer checking a revision before asking for full Gallery data. [Save and startup](src/runtime/app.js) · [Edit queue](src/state/inline-edit-queue.ts) · [Playback bookmarks](src/runtime/music.js)
- **Prototype.** The typed storage adapter now handles raw reads and local commits for startup, recovery and ordinary saves. In two disposable Chrome contexts, one at phone width, the test drives the normal Focus controls, sends the resulting backup-compatible snapshot to a mock HTTP transport, and reloads the winning snapshot in the second browser. The stale draft survives reload and export. A retry after a dropped acknowledgment receives the committed revision without duplicating the completion. The prototype drives the transport from the test runner. The local opt-in section describes the app’s own queue and sign-in. [Storage adapter](src/persistence/workspace-storage.ts) · [Two-browser test](tests/browser/workspace-sync.spec.ts)

## Local Supabase proof

The sync branch has two RPCs, an owner-only database migration, and a typed HTTP transport. The local Supabase stack runs Auth, PostgREST and PostgreSQL. A synthetic owner signs in with a code from Mailpit. A second authenticated account and an anonymous request are refused. Two simultaneous writes from the same revision advance it once. A repeat receives its original receipt even after the workspace has advanced again. The test also covers direct access, exact JSON round trips through Postgres, an invalid token, session refresh and sign-out, and invalid or oversized snapshots. [Migration](supabase/migrations/20261204094500_private_workspace.sql) · [HTTP transport](src/persistence/supabase-workspace.ts) · [Integration test](tests/workspace-supabase.test.ts)

**Rerun locally.** This was verified with Supabase CLI 3.5.0 and the native Apple Silicon stack. The same CLI supports a Docker runtime on supported hosts. On macOS use a temporary path without spaces for `SUPABASE_HOME` because the bundled PostgreSQL key helper invokes its path through a shell. Keep the generated environment file in the ignored `.build` directory. [Local runtime options](https://supabase.com/docs/guides/local-development/docker-and-native-runtimes)

```sh
umask 077
mkdir -p .build
export SUPABASE_HOME="$(mktemp -d /tmp/hq-sync-supabase.XXXXXX)"
export DO_NOT_TRACK=1
export HQ_SUPABASE_TEST_CLI="$(command -v supabase)"
supabase stack start --runtime native --stack hq-sync-check --exclude studio,analytics,realtime,storage,functions,pooler --eager > .build/sync-supabase-start.log 2>&1
supabase stack status --stack hq-sync-check --env --output-format text > .build/sync-supabase.env
HQ_SUPABASE_INTEGRATION=1 node --env-file=.build/sync-supabase.env --test tests/workspace-supabase.test.ts
supabase stack stop --stack hq-sync-check
```

The integration test provisions and removes its own synthetic Auth accounts. For the hosted pilot, the administrator invites the owner, inserts that Auth user ID into the singleton `hq_sync.workspace` row, and disables public signup. The migration starts with an empty workspace. The explicit setup action creates its first revision. The hosted Mac sign-in and first upload are verified. The physical iPhone round trip is pending.

## Local opt-in flow

Open **Profile and preferences → Workspace → Workspace sync** in a configured build. Enter the email code, then choose to upload the first copy, open the synced workspace, or resume saved edits on this device. HQ reopens on the device’s original local workspace after sign-out. Signing back into the same account can resume an unsynced draft. Recovery and rejected-copy downloads are hidden while signed out and return when the same owner reopens the same workspace in that browser. The ordinary build continues to use its existing localStorage. The isolated Sandbox uses sample data and has no sync controls.

Sync saves each draft to IndexedDB before uploading. One tab at a time can edit the synced workspace in the same browser. Another device can edit in parallel. If its save wins, HQ first checks whether this device only appended tasks to existing lists. It can rebase those additions onto the synced copy if the affected lists still contain their original tasks in order and task IDs do not collide. It waits for active editors to close before applying the combined copy. Other conflicts pause uploads and keep the pending draft through reload. In **Workspace sync → Review sync options**, you can stay on this device’s copy or open the synced copy. The review also offers an optional backup download. After you open the synced copy, use **Download recovery copy** to retrieve the most recent saved draft. Regular backups and sign-out are under **Backups and account**. Sync checks for updates on open, resume, reconnect and **Sync now**, and every 30 seconds while the synced page is visible and online. A check sends the current revision, so the backend only returns a workspace snapshot when that revision changes. Cloud pulls wait for active editors and pending edits. Incoming updates preserve scroll when the current route stays open. Cloud pulls and automatic task rebases commit their revision and snapshot to IndexedDB before changing the view. HQ queues a rebased draft for upload after activation. If a local edit starts against the old visible snapshot during that commit, HQ keeps it for conflict review. If the cache write fails, a later foreground check can retry. The configured build needs IndexedDB and Web Locks in a secure context. [Dialog and setup](src/app/workspace-sync.tsx) · [Save queue](src/persistence/workspace-sync-session.ts) · [Web Locks browser support](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API)

The cloud limit is 5,000,000 bytes of raw UTF-8 workspace JSON. Larger drafts stay on the device. If a draft is too large or the server definitively rejects its save, **Download rejected copy** retains the most recently rejected draft through reload and after a later successful sync. Edit the workspace or restore a smaller backup to queue a different copy. If the outcome is uncertain, HQ retries the same operation ID and snapshot so a lost response cannot create a second cloud revision.

To rerun the browser checkpoint, use the same environment variables and local stack from the preceding section. Run these commands before stopping the stack. They use a separate port from the daily development server. To exercise links instead of codes, set `VITE_HQ_SUPABASE_SIGN_IN=link` on the build and `HQ_SYNC_BROWSER_AUTH=link` on the test command.

```sh
npm run test:runtime:build
VITE_HQ_SUPABASE_URL="$(node --env-file=.build/sync-supabase.env -p 'process.env.API_URL')" \
VITE_HQ_SUPABASE_PUBLISHABLE_KEY="$(node --env-file=.build/sync-supabase.env -p 'process.env.PUBLISHABLE_KEY')" \
node_modules/.bin/vite build --mode test --outDir .build/browser
HQ_TEST_PORT=4187 HQ_TEST_SERVER=static HQ_SYNC_BROWSER=1 node --env-file=.build/sync-supabase.env \
  node_modules/.bin/playwright test tests/browser/workspace-opt-in.spec.ts --workers=1
```

The browser test provisions and removes a synthetic owner. Two disposable Chrome sessions use real local Auth and Postgres. One session has a phone viewport. The test covers a dropped save response, a reload with an offline draft, an aborted task rebase and retry, two competing versions, export and recovery, one completion in History, restoring after a rejected upload, Undo, sign-out with pending edits, and Sandbox isolation. The [hosted pilot card](https://trello.com/c/sh0l2pst) tracks the next checkpoint. Publish to a second owner-private Sites project with its own test database and URL after publication approval, then open that URL on Mac and iPhone. [Browser test](tests/browser/workspace-opt-in.spec.ts)

## Account workspaces

An account build uses `VITE_HQ_ACCOUNT_SYNC=true`. Sign in once with an email code to open the same workspace on each device. New accounts start empty. HQ migrates an existing account's cloud snapshot to records on first open. Local-only beta workspaces move when their owner explicitly exports a backup and restores it into the account workspace.

### Data and sync

The account service stores versioned workspace records, including notes, tasks, dated History, layout, and other board data. Records remain compatible with the v1 JSON backup contract. The client converts the full in-memory workspace into keyed records at the persistence boundary, so each save still walks that in-memory workspace. The IndexedDB cache only writes changed server records and a durable queue of pending edits. A save uploads its changed records rather than re-uploading the workspace. The server allocates committed per-workspace versions and clients pull bounded pages from the last committed cursor. Deletions leave versioned markers so another device can catch up. A small save commits together, including task and History changes. Larger saves stage in batches and activate atomically, up to 8,192 records and 20 MB per staged operation. Retries keep their operation IDs. After a competing write, HQ rebases each pending action against the latest records. Independent field edits and additions to the end of a list merge automatically, so Focus can keep tasks added from both devices. HQ keeps linked changes, such as a task completion and its History entry, together.

When edits cannot merge safely or the server rejects an individual save, HQ keeps the original action on that device and continues syncing unrelated changes. A note with two saved versions shows the confirmed synced text and the newest saved draft. Choose a version on the card before editing that note again. Other held actions are recoverable under **Workspace sync → Saved edits to review**. These downloads are workspace backups.

A backup restore is based on the workspace version that device had seen. If another device changed the workspace in the meantime, HQ keeps the proposed restore for review. The user can download the backup or restore it again from the latest workspace. Staged restores apply together and a retry can retrieve the outcome even after another staged save starts.

A browser that has successfully opened the workspace online can reopen it offline after its app shell is cached. The service worker caches versioned public assets only. Workspace data stays in account-scoped IndexedDB. First sign-in and first open on a new device need a connection. Signing out clears the device's offline access hint. A disconnected device cannot learn about remote revocation until it reconnects.

Valid JPEG previews are stored separately in the private `hq-account-media` bucket under owner-scoped, content-addressed keys. The workspace records contain only references to those bytes. Legacy backup exports preserve inline previews for portability. Invalid historical previews stay in their original backup representation. Original files and attachments outside the existing preview feature still use their external links.

### Migration and recovery

Apply the account migrations through `20261209100400` before serving this frontend. Older account builds can still make ordinary saves against the migrated database. Legacy imports are version-checked and staged; clients cannot see a partial import. After activation, the old snapshot is retained as a read-only rollback/export archive and legacy writes are rejected. Local pending edits from the prior account pilot are available from **Workspace sync → Backups and account**. If a server restore presents a different workspace identity or earlier record cursor, the account startup screen offers to export the saved device copy and protects it from overwrite.

Treat application and database rollback separately. A build using the old snapshot protocol cannot edit workspaces that have activated record sync. Restore access with a record-compatible build. To return an owner to the old protocol, export their latest record-based workspace first and rehearse restoring that export to a separate environment. Set a retention window for the old archive, tombstones, receipts, and unreferenced preview objects before hosting a public cohort. Database backups and object storage recovery need separate rehearsal.

### Hosted configuration

The [account staging release](MIGRATION.md#account-staging) uses a branch deploy on a separate Netlify site with its own Supabase project. Set the branch deploy context to use the exact branch origin and its own session key. Keep auto-publishing locked for the staging site’s main URL. Supabase blocks changing the email template on a free project using its default SMTP service. Configure a transactional SMTP sender before applying the six-digit template, then verify delivery to the invited address. Netlify plans without environment scopes use site-level values. Keep the session key marked as a secret for the published context and keep it out of browser build variables. [Supabase SMTP](https://supabase.com/docs/guides/auth/auth-smtp) · [Netlify function environment](https://docs.netlify.com/build/functions/environment-variables/)

Use a separate account Supabase project. Keep public signup and anonymous sign-in disabled for invited cohorts and configure the six-digit email template and production mail delivery. Set `HQ_SUPABASE_URL`, `HQ_SUPABASE_PUBLISHABLE_KEY`, `HQ_ACCOUNT_SESSION_KEY`, and `HQ_ACCOUNT_ORIGIN` in the Netlify Functions environment. The key is 32 random bytes encoded as base64url. Rotating it signs existing sessions out. The origin is the exact HTTPS address. Account builds emit security headers for Netlify. Check the headers, HTTPS login, a real mail delivery, storage isolation and hosted CDN cache settings, recovery, and a physical iPhone before onboarding users. The hosted Storage origin receives owner-scoped user requests, while HQ’s gateway checks live sessions before returning media. Previously downloaded copies on disconnected devices cannot be removed remotely.

Account actions run behind a same-origin gateway and owner-checked database functions. Supabase tokens are sealed in HttpOnly cookies. **Workspace sync → Backups and account → Sign out other devices** revokes the other online sessions while preserving the current one. Workspace contents are readable by the application and authorized backend operators under the standard cloud model. End-to-end encryption is separate work. The browser-local beta and existing owner-sync build retain their current modes.

To check overlapping offline edits without a database, run the account browser regression against its controlled gateway. Add `HQ_ACCOUNT_TEST_WEBKIT=1` to use iPhone-sized WebKit for the second device.

```sh
VITE_HQ_ACCOUNT_SYNC=true HQ_ACCOUNT_CONFLICTS_BROWSER=1 HQ_TEST_PORT=43193 \
  npm run test:browser -- tests/browser/workspace-account.spec.ts -g 'both devices can keep syncing'
```

To exercise the real gateway with a disposable Supabase stack, use the stack setup above and keep it running during the test. Set `HQ_SUPABASE_TEST_PROJECT` or `HQ_SUPABASE_TEST_STACK` when the stack uses another project directory or name. For iPhone-sized WebKit, install the pinned browser and set `HQ_ACCOUNT_TEST_WEBKIT=1`.

```sh
node --env-file=.build/sync-supabase.env --input-type=module - <<'JS'
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
const result = spawnSync('npm', ['run', 'test:browser', '--', 'tests/browser/workspace-account.spec.ts', '--workers=1'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_HQ_ACCOUNT_SYNC: 'true',
    HQ_LOCAL_ACCOUNT_SERVER: '1',
    HQ_ACCOUNT_BROWSER: '1',
    HQ_TEST_PORT: '43187',
    HQ_SUPABASE_URL: process.env.API_URL,
    HQ_SUPABASE_PUBLISHABLE_KEY: process.env.PUBLISHABLE_KEY,
    HQ_ACCOUNT_SESSION_KEY: randomBytes(32).toString('base64url'),
  },
});
process.exitCode = result.status ?? 1;
JS
```

## Password sign-in

Set `VITE_HQ_SUPABASE_SIGN_IN=password` to show email and password fields with password-manager autofill. On the already-synced Mac, open **Profile and preferences → Workspace → Workspace sync → Backups and account → Set password** and enter a password directly in the app. The email link remains available for first-time setup or recovery. Keep the existing Supabase user ID and workspace. A successful sign-in still offers to open the existing synced workspace.

## Hosted pilot checkpoint

### Preserve scroll during sync

Site v7 was deployed owner-only on December 4, 2026. Incoming snapshots preserve the scroll offset on the current page while still resetting stale editor state. A 390 px browser test verified that a remote rename and deletion arrive while the receiving page stays scrolled. The physical iPhone retest is pending.

| Pilot artifact | Version |
| --- | --- |
| Sites source commit | `dbaf478583d6b11699a9ac70217eda06eb70b8a5` |
| Saved Site version | `appgprj_6b12dc5701888191ae2446fc43710170~appgver_1fec8ce0c0f08191b5662e60127faf15` |
| Deployment | `appgdep_6b13308305bc81918d3953050b3ff3c5` |
| Frontend rollback target | v6, the initial foreground-check release |

### Foreground sync checks release

Site v6 was deployed owner-only on December 4, 2026. HQ checks for incoming changes every 30 seconds while visible and online. The two-browser local Supabase test verifies that a rename and a deletion appear on the receiving page without a reload. The physical iPhone check of this interval is pending.

| Pilot artifact | Version |
| --- | --- |
| Sites source commit | `bdbc02b93068914b7acc3be3b4295c482a7dda4d` |
| Saved Site version | `appgprj_6b12dc5701888191ae2446fc43710170~appgver_dcd8ce2f4ee48191a0683435f5809c07` |
| Deployment | `appgdep_6b132e5523d08191991cc867a51ac8b2` |
| Frontend rollback target | v5, the automatic task-merging release |

### Automatic task merging release

Site v5 was deployed owner-only on December 4, 2026. Independent task additions can merge automatically. The two-browser local Supabase test verifies that both tasks appear once, that an active editor defers the merge, and that overlapping edits still enter manual review. Physical iPhone acceptance for this change is pending.

| Pilot artifact | Version |
| --- | --- |
| Sites source commit | `8f7247a757c637b740bbd16207ca19388f969d8b` |
| Saved Site version | `appgprj_6b12dc5701888191ae2446fc43710170~appgver_bd756a4a795c819199488bf61b59a8a5` |
| Deployment | `appgdep_6b132440994c81918327a8e16d9e46be` |
| Frontend rollback target | v4, the mobile conflict-review release |

### Mobile sync dialog release

Site v4 was deployed owner-only on December 4, 2026. The dialog puts sync status and the next action first, guides conflict review, and exposes the recovery download after switching copies. The offline overlap and recovery flow passed in two local browser sessions, including the 390 px viewport. Physical iPhone acceptance is pending.

| Pilot artifact | Version |
| --- | --- |
| Sites source commit | `5c775e48e84c319318860cfeb43fe85bba0669f2` |
| Saved Site version | `appgprj_6b12dc5701888191ae2446fc43710170~appgver_efcb2a367e748191a0b89d649690b26c` |
| Deployment | `appgdep_6b13204815c88191b9e66a4ab08c8dc3` |
| Frontend rollback target | v3, the prior password pilot at the same URL |

### Password pilot release

Site v3 was deployed owner-only on December 4, 2026. The Mac remains the starting point for setting the password on the existing owner account. The iPhone can then use email and password, with the existing email link available as a fallback. Hosted password setup and a physical iPhone sign-in still need owner verification.

| Pilot artifact | Version |
| --- | --- |
| Sites source commit | `b74f360a100e24c030abff7a1388793ea224ca8c` |
| Saved Site version | `appgprj_6b12dc5701888191ae2446fc43710170~appgver_9e95a4c2bd5c8191b50ba8330ca8917f` |
| Deployment | `appgdep_6b13190d09408191986249f8efc3d56b` |
| Frontend rollback target | v2, the email-link pilot at the same URL |

### Email-link pilot checkpoint

**December 4, 2026.** Site v2 connects the separate pilot URL to its own Free Supabase project in US East. Migration `20261204094500_private_workspace` was applied in the SQL Editor. The workspace has one designated owner, starts at revision zero, and public signup is off. Signed-out HTTP requests to both database functions were denied. The pilot homepage, sign-in callback and app bundle also require Site access. [Open the private pilot](https://matias-hq-sync-pilot.yosoymatiasn.chatgpt.site)

| Pilot artifact | Version |
| --- | --- |
| Sites source commit | `875532e43574cf10944f6cb506871a473c4090da` |
| Saved Site version | `appgprj_6b12dc5701888191ae2446fc43710170~appgver_284875792b448191a87a4501b75106c2` |
| Deployment | `appgdep_6b12fd0646988191b0ab8cafdccdac6d` |
| Frontend rollback target | v1, the browser-local pilot at this same URL |

**First sync.** On the iPhone, open the pilot in Safari. Open **Account → Workspace sync**, request the email link, and open the newest link in the same browser. Choose **Open synced workspace**, then complete the sample task in Today’s Focus. Resume HQ on the Mac and check Focus and History. The Sandbox sample remains separate from the synced workspace. [Pilot checklist](https://trello.com/c/sh0l2pst)

The hosted build uses Supabase’s default email links with PKCE. The browser shares the short-lived verifier across tabs on the pilot origin and clears it when the link returns. The build sets `VITE_HQ_SUPABASE_SIGN_IN=link` with the project URL and publishable key. Local testing exercises both codes and links, including reload, offline recovery and revision conflicts. The 16 production checks passed against the configured bundle. The owner accepted the invitation and completed the email sign-in on the Mac. The Mac showed Synced, and a read-only query confirmed that hosted revision 1 contains the sample task. Email sign-in and the return sync in physical Safari remain to be verified. [Supabase email delivery limits](https://supabase.com/docs/guides/auth/auth-smtp) · [Supabase PKCE flow](https://supabase.com/docs/guides/auth/sessions/pkce-flow)

## Scope and backend choice

- **First release.** One owner, one private workspace, and sync while HQ is open. Open or resume HQ on either device, see the latest saved workspace, edit it, and see the result on the other device when it opens, resumes, or checks for updates while visible. An already open session can retain edits when the connection drops. A fully offline launch and automatic merging can be considered separately if use warrants them. [Offline iPhone tracking](https://trello.com/c/U7sNZBO4)
- **Frontend.** Keep the production React/Vite app at its existing Sites URL. Keep the existing public Site audience. Verify that signed-out browsers and other accounts cannot read or write the synced workspace before enabling real sync. [Current Site access check](MIGRATION.md#current-release). Keep the storage decision behind the existing workspace owner in [app.js](src/runtime/app.js). A task should still go through [setTaskDone](src/runtime/daily-history.js) so Focus, Upcoming, and History agree. Feature code should only need to know whether an edit was saved on this device or synced if it displays that status.
- **Preferred backend.** Pilot Supabase Auth and Postgres. A single v1 snapshot in a Postgres `json` column fits HQ’s existing model and lets the frontend stay a static Sites app. Postgres can atomically check which revision the edit started from and advance the workspace with one transaction. Supabase handles sign-in and gives the database its own authorization boundary. A small browser adapter, the SQL migrations, and the sync controller should explain the entire path from Save to the database. [Supabase Auth](https://supabase.com/docs/guides/auth) · [Row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Database functions](https://supabase.com/docs/guides/database/functions)
- **Alternatives.** Sites-native D1 could reuse ChatGPT sign-in through server code. It requires converting the static deployment to a Worker, and the 2 MB D1 row limit is below HQ’s 2.5 million-character Gallery preview budget before History and other data. That option would need a separate media strategy for a complete workspace. Firestore’s document size limit also makes an all-in-one v1 snapshot awkward. Portable JSON keeps both options open for a later design. [Sites data and connections](https://learn.chatgpt.com/docs/sites/data-and-connections) · [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) · [Firestore limits](https://firebase.google.com/docs/firestore/quotas)

## Workspace, identity, and save rules

**What syncs.** Use the existing v1 export scope as the starting point. That includes tasks, Focus and daily history, notes and check-ins, People, NYC, Dev notes, layouts, preferences, Gallery previews, and saved references such as Obsidian paths. Review this scope on the one-time setup screen before upload. Carry forward IDs, relationships, dates, unknown fields, and reference crops. Spotify credentials and playback session state, weather cache, browser routing, and unsaved form drafts belong to the device or tab. Spotify favorites and task listening bookmarks are workspace content. Original photos and Obsidian files rely on their own storage. [Workspace shape](src/persistence/workspace-v1.ts) · [Backup encoding](src/persistence/workspace-storage.ts)

**Identity and access.** Pre-create the one permitted backend user, disable public signup, and use that user’s immutable Auth ID for ownership. Use the hosted pilot’s email sign-in link in the browser that requested it. The local stack also supports email codes. Verify real mail delivery and the provider’s SMTP requirements on a private candidate. The Site sign-in controls who opens the frontend. The database controls who can read and save workspace data. The public build contains only the project URL and Supabase publishable key. Privileged credentials live in provider-side administration. Authorize every read and write by owner, revoke direct client mutations, and expose a single scoped save function. If it runs with elevated privileges, use a fixed search path, explicitly qualify objects, and check the authenticated owner inside the function. An anonymous request and a second signed-in user should both be denied reads and mutations. [Email codes](https://supabase.com/docs/guides/auth/auth-email-passwordless) · [SMTP](https://supabase.com/docs/guides/auth/auth-smtp) · [Function privileges](https://supabase.com/docs/guides/database/functions)

**Data contract.** Store a workspace ID, unique owner ID, snapshot, schema version, monotonically increasing revision, and server update time. Accept the HQ-serialized snapshot as a string, validate its JSON syntax on write, and read the stored JSON back as text. Postgres’s `json` type preserves input text. Keeping the version as separate metadata avoids JSONB normalization and loss of older values that the existing codec can round-trip. Apply the existing v1 workspace validator in the app. During development verify byte size limits against the actual Supabase request path. Use the explicit setup action to create revision 1 with the same retry protection as later saves. A second setup attempt opens the existing workspace. Save with the expected revision and a unique operation ID. Check ownership, expected revision, basic payload shape and size, and record a small operation receipt in the same transaction as the new snapshot. Replaying a committed operation returns its original receipt even if the head has moved. Reuse of the ID for a different payload is an error. The receipt contains the revision, operation identity, and payload fingerprint, with workspace contents stored in the workspace record. Use the existing application validator and ordered migrations on upload preparation and remote hydration. A malformed or unsupported remote snapshot opens recovery against the last valid local copy. A publication that changes the transport contract must handle a stale client explicitly. Keep the cloud revision separate from the v1 backup format and its existing restore identity. [Postgres JSON types](https://www.postgresql.org/docs/current/datatype-json.html) · [Row locking](https://www.postgresql.org/docs/current/explicit-locking.html#LOCKING-ROWS)

**What the browser saves.** Keep the default local-only route using [the current storage codec](src/persistence/workspace-storage.ts). In opted-in mode, persist the last confirmed snapshot and write queue in IndexedDB, scoped to account and workspace. A local write must finish before HQ says “Saved on this device.” Show “Synced” when every pending edit has a server receipt. Persist each receipt, queue advance, and confirmed local copy together before sending the next write. If browser storage fails, keep the in-memory edit available for JSON export and show the failure. Keep the initial transport simple with one request in flight per editing session and durable operation IDs. Coalesce unsent inline edits, process confirmed edits in order, and advance a later edit’s base only when it actually descends from the acknowledged edit. Use an exclusive browser lock so two tabs cannot overwrite the same pending queue. On reload, a pending draft is recoverable. A backgrounded tab can resume an interrupted request safely.

**Incoming changes and conflicts.** Check for a newer revision on open, resume, reconnect, manual refresh, and every 30 seconds while visible and online. Fetch the full snapshot when the revision changes. Apply a validated update through the existing workspace owner when the session is clean. Defer replacing active drafts, drag sessions or pending edits, and recheck the workspace identity before applying a late response. If another device has advanced the server from the same base, pause that draft’s automatic uploads, show which copy is live, and keep the local edit exportable after reload. Let the user retain a copy, load the cloud version explicitly, and reapply the intended change there. Whole-workspace replacement belongs to the separately confirmed Restore flow with a fresh expected revision. Preserve the existing restore guard for old dialogs and undo actions. Server timestamps are for display. The expected revision decides whether a write can proceed.

**Network and session behavior.** Local-only is the default, with a deliberate “Set up sync” action. Make status available from the account menu. Use “Saved on this device,” “Synced,” “Sign in to resume,” and “Changes on both devices” where appropriate. Retry transient failures with backoff and the same operation ID. Pause on auth expiry, invalid data, storage failure or conflict and provide the appropriate recovery action. Scope cached data to a trusted browser and disclose that on sign-in. On sign-out stop the transport and hide account data. Keep pending edits in the trusted browser and offer to resume them after the same owner signs in again. A late response from an earlier account or workspace is ignored by the session that replaced it. Use local fixtures exclusively in Sandbox and ordinary preview runs. Test that the candidate can reach the backend over HTTPS under the Site’s actual browser policy before choosing a production configuration. [Startup, save, cross-tab updates](src/runtime/app.js) · [Restore and recovery](src/runtime/backup.js) · [Inline edits](src/state/inline-edit-queue.ts)

## Incremental delivery and acceptance

| Phase | Work | Acceptance |
| --- | --- | --- |
| **0. Confirm the use case and baseline** | Try Today’s Focus, a task edit, and a routine completion on the current private Site on iPhone. Use a synthetic v1 backup to rehearse export and restore. Measure serialized bytes for a typical fixture, long History, and Gallery-heavy fixtures. List which changes currently call the save path, including startup normalization, sidebar actions, and task playback bookmarks. | One recurring Mac-to-iPhone workflow is identified. Backup round-trip preserves IDs, unknown fields and media. The baseline records load/save behavior, payload bytes and expected transfer frequency. The local prototype can proceed while physical phone acceptance is pending. |
| **1. Prove the app’s persistence boundary locally** | Add a small typed boundary at [the workspace save and replacement path](src/runtime/app.js), keep the current storage route as default, and exercise an async in-memory transport with two independent browser contexts. Route feature commands through the existing save, validation and replacement paths. Pass one real completion through the commands into Focus and History. | Local mode still passes current persistence, recovery, Sandbox and editor checks. A simulated stale save keeps both copies recoverable. A failed restore leaves the active workspace usable. The save path is explainable from the task command through the workspace owner to the transport. |
| **2. Stand up the backend with synthetic data** | Create versioned Supabase SQL migrations and tests in the repo. Start the local Supabase stack via CLI and containers, then use a separate hosted dev project for HTTPS, sign-in and delivery checks if needed. Add one adapter for auth, reads, and the guarded write. Exercise create-once, read, conflict, duplicate request, invalid data and auth session expiry. Test local and candidate configuration independently. | Two simultaneous writers produce exactly one new revision. A response lost after a commit and retried later results in one write. Anonymous and wrong-user sessions fail each data operation. A local-only build and its opaque Sandbox send zero cloud requests. [Supabase local development](https://supabase.com/docs/guides/local-development) |
| **3. Connect the opt-in app flow** | Add the durable browser queue, sync status, initial connect, resume, sign-out, and conflict recovery. Replicate a single sample workspace that contains existing v1 shapes. Use the full snapshot to exercise cross-feature consistency while limiting the initial demo to editing a task, completing it and checking its History. | An accepted local edit survives reload and connection loss. A stale or delayed response cannot undo newer edits. Test two tabs and two device contexts, including a race with an open editor, an Undo, a restore, and a sign-out. Dev and Sandbox remain safe to open while working on code. |
| **4. Rehearse on devices and qualify a release** | Publish the hosted test candidate to a second owner-private Site after approval. Test its separate URL and sample workspace on physical iPhone Safari and Mac. Edit a task on the Mac, complete it on the iPhone, resume on Mac and check the same task’s Focus and History. Repeat across a connection drop, an expired session, and overlapping edits. Validate actual payload sizes, media load times and routine/background save frequency. Exercise the recovery and rollback steps below. | One completion is recorded under the intended date, with zero lost or duplicated edits. Clean resume or Refresh displays a normal-sized update within an initial target of five seconds on healthy Wi-Fi. Record observed values on Wi-Fi and cellular before setting a real-data limit. Gather the exact artifact and database migration versions for review before release. |
| **5. Enable real sync once explicitly approved** | Apply the verified schema to the production project, confirm authorization in that project, and publish the tested build at the existing public URL. Opt in on the authoritative device using the steps below. Check both devices, verify the first portable post-cutover backup, and monitor initial use. | Remote and local exports match semantically, including representative media, layouts, Focus and History. A fresh device can open the correct workspace. A portable export has been restored successfully in an isolated profile. Record the deployed artifact, schema version, backup location and the date of the rollback rehearsal. |

## Friends-and-family beta

The beta is a separate Site built with `VITE_HQ_BETA=true`. Its build disables workspace sync and preserves local backup export and restore. Build without production Supabase settings and verify that the beta artifact and the signed-out Account menu expose no sync entry point.

## Everyday HQ rollout

The public everyday HQ Site uses the separate **Personal HQ Production** Supabase project (`tfygxvcqboaeqxtckxbk`). Production runs the owner-scoped schema. Public signup and anonymous sign-in are off. The Auth configuration requires at least 15 password characters and recent authentication for password changes. Verified the owner can read the empty row, signed-out and signed-in non-owners cannot read or write it, and the server rejects a 14-character password. The production workspace remained empty at revision zero after publishing Site v54 on December 4, 2026.

The owner confirmed the Mac backup and its restore check. In the Mac browser with that workspace, open **Account → Workspace sync → Use a sign-in link**. Once signed in, choose **Upload this workspace**. When HQ shows **Synced**, set a password under **Backups and account → Set password**. The iPhone can then sign in with email and password and choose **Open synced workspace**. The first real-data upload was confirmed at revision one. The remaining everyday iPhone and cross-device checks are tracked on [live workspace acceptance](https://trello.com/c/44M2Xy4t). [Release record](MIGRATION.md#current-release)

## Real-data cutover and rollback

1. **Choose the starting workspace.** Identify the Mac or browser profile with the newest intended data. If the phone already has its own work, export from both devices and keep both files off-device before choosing a starting copy. Use the application’s export control for real data. Keep any unique phone changes available to reapply after setup. Rehearse with synthetic fixtures in disposable profiles.
2. **Connect the Mac first.** Show what leaves the device, validate the selected snapshot, then create the first cloud revision once. Read it back, compare the normalized content and counts locally, and verify representative photos and links. Switch this browser to cloud-backed mode only after that succeeds. The pre-cloud browser copy remains independently recoverable.
3. **Connect the iPhone.** Sign in and choose to open the existing remote workspace. If there is local data, offer export before switching. A new browser starts with the remote copy. Check tasks, Today’s Focus, History, and a Gallery, then make a reversible edit and verify it on the Mac. Download a fresh portable backup.
4. **Recover with the smallest safe change.** Pause syncing when identity, data integrity or save state is in doubt. Preserve a portable copy of the last valid remote snapshot and export pending drafts on each device. A provider outage can use the last validated device copy. Restore an older backup as a deliberate new revision after preserving the current one. Compare both archived and pending data before replacing anything.
5. **Roll back code and data deliberately.** For a frontend problem, first try the prior compatible artifact with the existing backend. If rolling all the way back to the pre-sync Site, the old code reads the old browser key. Explicitly import the verified latest export at that same origin and keep divergent drafts as separate backups. An older artifact alone would show the pre-cloud copy. Rehearse this on disposable data before cutover. Keep the last compatible schema and saved artifacts available. After a point-in-time database restore, pause uploads and reconcile the restored head against archived drafts before reopening sync. If the revision sequence moved backward, reopen under a fresh workspace identity so pre-restore writes cannot be replayed against it.

## Verification and ownership

- **Automated.** Reuse [persistence tests](tests/persistence.test.ts), [logic tests](tests/smoke.test.cjs), [History browser checks](tests/browser/history-view.spec.ts), and [Sandbox production checks](tests/production/sandbox.spec.ts). Add focused tests for stale snapshots, lost receipts, two tabs saving distinct edits, edits during an in-flight request, unload/reload, quota failure, failed import, anonymous and wrong-user access, and a Gallery-heavy workspace. Verify v1 raw and envelope imports, export parity, recurring dates and shared-source IDs. For the release run lint, typecheck, format, logic, built-browser and clean-production checks in the repo’s documented order. [Verification workflow](AGENTS.md#verification-and-release)
- **Size and cost.** Start with embedded previews in v1 so the first pilot can prove compatibility. Measure full snapshot bytes, how often content changes, and the reads and writes a week of actual use would extrapolate to. Fetch lightweight revision metadata when possible, and coalesce saves. If Gallery bytes make routine sync too heavy, move previews to owner-private object storage in a separate phase with a portable export and a restore drill that includes those files. The pilot can use the free tier, subject to inactivity pauses. Choose retention and hosting costs before real data. Verify the tested snapshot cap in both the app and the backend. If a save exceeds it, keep the edit available locally for export. The free tier requires separately managed backups. [Supabase pricing](https://supabase.com/pricing) · [Database backups](https://supabase.com/docs/guides/platform/backups)
- **Operations.** Keep database migrations reviewable and use a separate dev backend. Diagnostics should record revisions, payload sizes and error codes. Workspace contents and credentials belong in the protected paths above. Record who controls the production project and who can suspend writes during recovery. Define how often an off-device export is taken and where it is kept before cutover. For the initial trial, take an export at cutover, after material changes, and weekly while actively testing. Confirm you can restore using an independent browser. Keep a short README setup section once implementation supplies real commands, covering local run, test data, database migrations, browser sign-in, and export/restore.
