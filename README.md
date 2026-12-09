# Personal HQ

A daily launchpad built with React, TypeScript and Vite. HQ has a browser-local build and an account build that syncs across devices. [MIGRATION.md](MIGRATION.md) records releases. [SYNC.md](SYNC.md) covers account workspaces, local sync testing, and recovery.

Use Node 24.18.0 (`nvm use`), then:

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:4173. If your workspace is saved at http://localhost:4173, export a backup there and import it at the new address. Dev and preview both use port 4173 and fail if it is busy.

For testing on another device on your local network, run `npm run dev -- --host` and open the Network URL that Vite prints.

Edit `src/` for React/TypeScript features, `src/runtime/` for retained JavaScript modules, `src/styles/index.css` for the ordered stylesheet entry, and root `index.html` for static dialog hosts. `src/app/start-runtime.ts` preserves startup order through explicit imports; `public/theme-init.js` only applies the pre-paint theme. **Edit source files and regenerate `dist/` with the build.** The [source map](AGENTS.md#source-map) gives feature entry points.

```sh
npm run build
npm run preview
```

HQ uses clean paths such as `/areas/acting` on Vite and Netlify. Builds include Netlify’s `_redirects` fallback so a direct visit or refresh loads HQ at the requested path. On ChatGPT Sites, HQ uses hash links for static hosting. For another host without rewrites, build with `VITE_HQ_HASH_ROUTING=true` to use hash links. For the hosted artifact and rollback procedure, see [Current release](MIGRATION.md#current-release).

**Sandbox previews:** Vite generates `sandbox.html` and hashed classic-script and CSS assets from the same React entry. The iframe keeps `sandbox="allow-scripts allow-forms"`; it cannot access browser storage or its parent’s workspace. This avoids requiring CORS headers on ordinary static hosting. Development serves the same isolated build on demand and invalidates it when source changes; use **Reset preview** to load the updated sample. Never edit generated preview assets. Tests interact inside actual frames, not only direct preview URLs.

With sync off, HQ stores data in the current browser. A fresh workspace starts empty. Set or clear your name under **Profile and preferences → Profile → Display name**. It appears in the Dashboard greeting and the sidebar home link, such as **Matías HQ**. Export backup saves a versioned JSON file with your HQ data, preferences, and stored photo thumbnails. External files such as original photos and Obsidian notes are referenced by links and need their own backups. Import backup accepts older HQ exports and replaces current data after confirmation once the browser saves the replacement. If startup can’t open your saved workspace, HQ pauses editing and keeps the saved copy available for download. You can restore a backup or confirm starting fresh. The default build keeps each browser profile’s workspace separate. Workspace sync is available in configured builds. The friends-and-family beta stores its workspace in the current browser. See [Workspace sync](SYNC.md#local-opt-in-flow). External fonts are optional; system fonts work offline.

On your first visit to the beta home page, you can enter a display name or skip the welcome. In the beta, open **Profile and preferences → Help** for shareable guides, a card reference, and illustrated examples. On Dashboard, use **+ Add task** in **Today’s Focus** to get started. The short prompt alongside it goes away after your first saved workspace edit. Use the weather button beside the date to see the forecast and clothing advice. Use **Profile and preferences → Workspace** to export or restore a backup.

In **Search**, choose **Search all HQ** to run the same query across the workspace when the current page has no matches.

Open **People** from the top-right account menu beside **Media**, or find it in **Search**. The directory opens even when it’s empty. Choose **Add person** and enter a name to start. Use **Everyone** for one card per person or **By Area** to browse rosters. People with no membership appear under **No Area**.

In an Area, choose **Add tab → Add People tab** to show that Area’s roster. For the first tab, start with **Portal details → Add tab…**. **All people** opens the central directory. When you choose **Add person** from a roster, type a name and select a matching profile to add that person to the Area. Choose **Create new person** to make a new profile. In a person’s editor, use **Area membership** to manage memberships. If your workspace already has a Relationships Area, its **People** tab shows its own roster. Use **Options for People → Remove tab** to remove the roster and clear its Area memberships. The profiles and their other memberships stay in the directory.

A person’s notes, reminders, birthday, and links belong to their shared profile. Removing someone from an Area updates that roster. **Delete person** removes the profile from the directory and all rosters. Older profiles without a saved Area membership appear under **No Area**. Older person reference links move into a **Links** card when HQ opens the workspace. Birthdays and dated reminders appear under **Coming up** for the next 30 days.

On Dashboard, choose **Add task** in **Today’s Focus**. When there are no available tasks to add, HQ opens the task form directly. In a fresh workspace, saving creates the **Tasks** card on Dashboard and adds the task to Focus. Check it off there and open **History** to see the completion.

On a phone, open the sidebar from the lower-left button and tap **Add area** beside **Areas**. On desktop, use the **+** in the same row. Enter a unique name and choose **Create area**. Capitalization and extra spaces still count as the same name. Area links use a readable address like `/areas/acting`. Renaming an Area keeps that address, and existing Area and tab bookmarks still open the same content.

Areas start without groups. Use **Manage Areas → Add group** to organize them when you need to. In the sidebar, select a group heading to collapse or expand it. Areas without a group appear as top-level links. Open **Manage Areas** from the three-dot button beside **Areas** to create or rename groups and drag groups and Areas into the order you want. An insertion line shows where a group will land. Dragging a grouped Area reveals a drop target beneath the list that removes it from its group. You can also click a grip for move controls and choose **No group**. **Save changes** applies the arrangement to the sidebar. You can pick an optional group when adding an Area. Backups include group names, membership, order, and expanded state. Open **Portal details → Add tab…** to create an Area’s first tab. Use **Add tab** beside the tabs to add more. Removing a regular tab moves its cards to the first remaining tab or back to the Area.

Give an Area an optional **Symbol** under **More options** when creating it or **Portal details** when editing it. Saved links use their site icon by default. In **Appearance**, add a custom icon, choose an image from Media, or clear a custom icon to return to the site icon.

Use **Add card → Routine** on Dashboard, Pinboard, or in an Area. Keep general routines together in a **Routines** Area and put topic-specific routines in their own Areas. Use **Card settings → On Dashboard** to show each routine all day, during a time window, or keep it in the Area. Existing standalone routines move automatically to Routines, and their old links open the corresponding card there. Older backups with duplicate routine step IDs are repaired when opened. A legacy checkoff follows a step only when its saved board and card identify that step uniquely. Ambiguous checkoffs keep their saved History entries. If the backup contains only a date marker, HQ keeps that marker in the backup without adding a completion row.

Use **History** in the top bar to review a day’s Highlights, Check-ins, Focus, Daily note, and Completed activity. Add a highlight directly or use the star next to a completed item to keep it in Highlights. Open a check-in to edit its answer or note and use **View history** to see its earlier entries. Switch to **Week** to scan answers and highlights, then select an entry to open its day. Pick a day in the week strip or select the date or week range in the calendar header to open the date picker. Select **Back to today** beside that date to return to today. On narrow screens, the button reads **Today**. On a future date, use **Plan your focus** to set an intention and add, remove, or reorder existing tasks that are eligible for that day. The plan appears in **Today’s Focus** when the date arrives. A dot marks a day with a saved entry or Focus plan. Under **Completed**, expand a board or card to see individual checkoffs. History saves the source names when an item is completed. Use the remove button next to a checklist checkoff to take it out of Completed, or **Undo** to bring it back. Its checklist and Focus status stay the same. In checklist **Card settings**, turn off **Show new completions in History** to leave future checkoffs out while keeping earlier dates. Older entries use their saved board labels and recover card names when the stored references still identify a list. Use **Open in Obsidian** in **Daily note** to open the selected day’s Obsidian note when configured. Use **Edit note** to update a past note. Today shows active check-ins. Past days show saved answers and notes, with **Show unlogged** available for backfilling. **Manage legacy inputs** on today’s view maintains older inputs without a standalone card. Existing numeric inputs appear under **Numeric records**. **Unfinished priorities** lets you bring a priority from the previous seven days into Today’s Focus. An overnight routine stays on the day its window began and resets when its next window starts.

Use **Add card → Check-in** on Dashboard, in an Area, on Pinboard, or on a People profile. Enter a title to create its check-in. Rename the card to rename the check-in in History. Turn off **Check-in active** in card settings to pause logging and yesterday reminders. Saved entries stay on their dates in History. Older grouped cards retain their original check-ins. Check-in cards show the last seven days. Tap a date box to cycle from unanswered to Yes, then No, then unanswered. The note icon beside today’s box opens today’s note and shows a dot once it is saved. A note icon below a past date marks that a note was saved. To edit a past note, open that date in History. The card and **History → Check-ins** share each date’s answer and note. Name each check-in so **Yes** means you met your goal. A streak counts consecutive Yes answers and includes today as soon as it has an answer. If today is unanswered, the streak starts counting from yesterday. The seven-day strip distinguishes Yes, No, and unanswered days. Naming an older empty Check-in card creates its check-in. Today’s Focus offers **Log yesterday’s check-in** when an active check-in is missing yesterday’s answer. New check-ins count toward reminders starting on the day they’re created. Earlier dates are available for backfilling.

Open a task, reminder, routine step, or Around Town schedule to set it to repeat every day, on selected weekdays, or monthly. Monthly schedules can use a numbered day, the last day, or a weekday pattern such as the second Sunday. A numbered day or weekday occurrence is skipped in months that don't have it. Set an optional date range to limit when repeats occur.

Dashboard **Coming up** lists tasks by date. Reorder tasks in their source lists. Coming up shows daily tasks while today's occurrence is open. Other repeating tasks show their next occurrence within the selected range and can be checked on the scheduled day. Custom Upcoming cards can preview future daily occurrences. Missed recurring occurrences do not accumulate, and completed occurrences stay in Daily History.

In **Around Town** (`/around-town`), save places, event listings, and links in editable categories. Filter by **Nearby**, **Free**, and **Drop-in**. If the filters hide all saved links, choose **Clear filters** to show them again. Use **Next 3 days**, **Tonight**, and **This weekend** in **Coming up**. New schedules default to the browser’s time zone and keep their chosen zone. Older schedules keep New York time.

Use **Links → Add link** in a task or reminder to attach a named web or Obsidian link. In routine **Step details**, find links and Reading Rotation under **Additional actions**. Use **Add Spotify link** to attach a track or album. Older shortcuts attached to steps become item links. Unassigned shortcuts are saved in a **Saved links** card on the Dashboard.

Dashboard, Areas, and Pinboard support Notes, Checklists, Links, Galleries, Upcoming, Check-ins, Routines, Reading Rotation, and Favorites. People profiles support the common cards for a person. Use **Add card → Checklist** for a task list, groceries, or reminders. A blank title displays as **Checklist**. Use **Add an item…** to add a row. Item settings open at the heading, and you can select any field to edit it. Notes can be untitled. In Card settings, **Width** offers **Half**, **Full**, and **Wide** where supported. Half-column cards use a full column when they need more room. **View → Compact** tightens Notes and Links and hides their title from the card while keeping it in settings and search. A populated compact Links card has **Add link** in its options. An empty card shows it on the card.

Add a **Gallery** card wherever you want photos. **View → Standard** shows an inset single photo or a grid. **Compact** shows a single photo edge to edge or multiple photos in a strip that scrolls when needed. **Frame** sets the shape for the entire Gallery. **Auto** uses original proportions for one photo and a consistent tile shape for several. The view and frame stay selected when the count changes. Click or tap a photo to open it, and use its pencil to edit its crop position or caption. Press and hold a thumbnail to reorder it, or open its photo editor and set **Position in gallery**. In the strip, use Card settings to add a photo.

Hover over a card to reveal its settings button on desktop, or Tab to it with the keyboard. The button stays visible on touchscreens.

Use **Card settings → Move to** to move a card between Areas, Pinboard, and Dashboard. The card goes to the destination’s first tab when there are tabs. Dashboard’s built-in Focus and Coming up cards and the Around Town page have their own controls. Dashboard pins and card-specific Upcoming filters follow the card. If you move a pinned card onto Dashboard, it takes the pin’s place.

Open **Media** in the account menu to upload and manage reusable photos. Galleries and your account picture can use the same saved preview with independent framing. Older Profile cards move to a regular **Personal** Area. To show an Area gallery on the Dashboard, pin it from the Area.

Drag a card by its top edge. The grip appears on hover. On touch, hold the same edge briefly to pick up the card. The card follows the pointer and its neighbors move to show where they’ll land. Drag over a compatible card to swap or between cards to insert. Release to use the arrangement on screen. Press Escape to cancel. Cards stay in their columns and close vertical gaps as their contents change.

On Dashboard, select the weather reading to open its forecast or the city name to see saved places. The city search field opens ready to type on desktop. On phones, tap the city search field when you want to bring up the keyboard.

On phones, the sidebar button and music controls sit below the scrolling page. From the Home Screen, the bottom controls sit in an inset bar and the app adds space around the screen edges. In everyday HQ, open the sidebar to get to Dev. In task and card editors, the fields scroll while Save and Cancel stay in view.

Dashboard, Areas, Pinboard, People profiles, and Around Town choose a layout based on the available board width. Narrow layouts follow the desktop arrangement until you move a card there. The phone stack shares the compact arrangement. Dashboard starts with Focus and Coming up on the left and routines on the right when both columns fit. A routine that reappears yields to cards occupying its saved spot. Each card uses its natural height. On wide layouts, the next card can fill the space beneath the shorter neighbor. See the [shared card layout](PROJECT.md#shared-card-layout) for the full rules.

Open **Appearance → Grid spacing** to set a default or choose a different spacing for the current page. The setting adjusts spacing in both directions and is included in backups.

Open **Dev → Sandbox** to compare cards, modules, dialogs, and pages side by side. Set each preview to a preset or enter a width from 200 to 1600 px. Previews use isolated sample data and the real app styles. To add a component, register its sample renderer in `src/runtime/sandbox.js`.

### Install on your phone

The friends-and-family beta saves in the browser or installed app where you use it. **Help → Backups** lets you export or restore a workspace. Import a backup in the installed app to bring in a workspace saved in the browser.

On iPhone, open the live HQ URL in Safari and choose **Share → Add to Home Screen → Open as Web App**. In Chrome on Android, open the menu and choose **Install** under **Install and create shortcut**.

For account HQ, open the installed app and sign in with your email code. It opens the same notes, tasks, and History as your other devices. The first open needs an internet connection. Devices with a cached workspace can reopen offline and send pending edits when they reconnect. Use **Profile and preferences → Workspace → Workspace sync → Backups and account** for backups or signing out of other devices. [Account sync and recovery](SYNC.md#account-workspaces)

For the legacy owner-sync build, start on your existing device. Enable **Profile and preferences → Workspace → Workspace sync** and upload your workspace if you haven't already. Then open HQ from the new Home Screen icon, sign in under **Profile and preferences → Workspace → Workspace sync**, and choose **Open synced workspace** to load the existing copy. iPhone Home Screen apps start with separate browser storage. Launch HQ while online. [Workspace sync and backups](SYNC.md#real-data-cutover-and-rollback)

### Smoke checks

Use `npm test` for the original smoke assertions, shared-state bridge checks and extracted TypeScript domain, persistence and presentation rules. The harness builds the real ES-module runtime into an isolated VM artifact with test-only binding access; it uses synthetic workspaces and storage. It covers startup, onboarding, legacy migration, task creation and completion through Focus, search, pins, backup restore and failure handling. `npm run typecheck` checks TypeScript and the typed runtime adapters. `npm run lint` checks Hooks/effect dependencies, import direction, new cyclic edges, checking-directive placement and CSS correctness; development roots use Strict Mode to exercise cleanup. `npm run test:browser` builds its instrumented browser artifact in `.build/browser`; those hooks never enter the normal `dist` build. `npm run test:production` verifies the clean production artifact on desktop/mobile without application globals.

Use `npm run test:browser` for the real React app in installed Chrome with disposable browser contexts. These tests never access your regular browser profile. They exercise editing, reload, cross-tab updates, backups, quota failure, React settings/grouped undo, Sidebar focus, Sandbox isolation, and desktop/mobile geometry.

For focused runs, replace the example spec with the affected feature:

- Built app: `npm run test:browser -- tests/browser/dev-panel.spec.ts`.
- Vite development: first `npm run test:runtime:build`, then `HQ_TEST_SERVER=dev npx playwright test tests/browser/dev-panel.spec.ts`.
- Plain static hosting: `HQ_TEST_SERVER=static npm run test:browser -- tests/browser/dev-panel.spec.ts`.

Browser tests manage their own server on port 4173 by default and refuse to reuse an existing server. Set `HQ_TEST_PORT=4187` to test while the development server stays open. Run suites sequentially because they share generated fixtures and output directories. `npm run format:check` verifies readable source formatting. `npm run test:styles` compares the production build with frozen v50 computed-style/geometry references; do not regenerate these from a refactored candidate.

For layout changes, use the Sandbox Pinboard page to compare wide, compact, and 390 × 844 layouts, with the sidebar pinned and unpinned. Change Grocery list between half and full and check Photo framing and Reminders placement. Check the same layout on Dashboard and an Area. With the Spotify dock closed and open, scroll to the last action on the Dashboard and an Area and check that it can be tapped above the dock.

### Spotify

In the friends-and-family beta, open **Music** to play **Quiet Keys**, **Slow Current**, or **Coffee House Bump**. The tracks play inside HQ without an account and continue while you navigate. Pause from the music dock. Use the volume slider when supported or your device’s volume controls. Quiet Keys and Slow Current are original synthesized loops made for HQ. [Coffee House Bump by OatCog](https://opengameart.org/content/coffee-house-bump) is available under [CC0](https://creativecommons.org/publicdomain/zero/1.0/).

Expand **Advanced Spotify setup** if you have your own Spotify developer app and want in-app Spotify controls. Spotify links attached to tasks open in Spotify when the advanced player is disconnected.

1. Open HQ at `http://127.0.0.1:4173/` or its HTTPS address. If you already use `http://localhost:4173/`, export a backup there and import it at the new address to carry your data over.
2. Create a personal app with your Spotify Premium account. Enable Web API and Web Playback SDK. In the beta, open **Music → Advanced Spotify setup** and copy the redirect URI shown there. In everyday HQ, open **Music settings**. Add that exact URI to the Spotify app. [Spotify developer setup](https://developer.spotify.com/documentation/web-playback-sdk/tutorials/getting-started) · [Redirect URI rules](https://developer.spotify.com/documentation/web-api/concepts/redirect_uri)
3. Paste the app’s Client ID into **Spotify Client ID**, choose **Connect Spotify**, and complete sign-in on Spotify.

Once connected in the beta, open **Music settings** from the dock to choose and play a background playlist under **Spotify playlists**. Choose **Jazz for Study**, **Peaceful Piano**, **Deep Focus**, or **Custom playlist** to enter your own link. The background music control resumes the selected playlist from its saved position in this tab. Add a Spotify track or album to a task, reminder, or routine step in any Area. The dock shows the album track number and links back to the task and its notes. It remembers whether it was open when you navigate or refresh the tab. After the last track in an album task ends, HQ stops Spotify playback and the task shows **Album finished** with **Replay**. Turn on **Keep playing after this album** in the expanded dock to let Spotify autoplay continue for that listen, including after a refresh. Further tracks play independently of the completed listen. If you finished listening elsewhere, open the task details and tick **Album finished** under its Spotify attachment. Check off the task when you're ready.

**Resume** uses the saved track and timestamp from the task. HQ checks the attached album’s current Spotify track list if the original track ID has changed. For older bookmarks without track numbers, HQ looks for one matching title and duration in the attached album. If HQ can’t verify the saved position, use **Resume** to try again.

Expand the player and choose **Save to Favorites** to keep the current track. On the first save, choose Dashboard, Pinboard, or an Area for the **Favorites** card. Choose any track on the card to play it. Use **Card settings → Move to** to move Favorites to another board. HQ backups include favorites, task attachments, listening bookmarks, and the background playlist. Spotify sign-in is stored separately in the browser, and streaming requires an internet connection.
