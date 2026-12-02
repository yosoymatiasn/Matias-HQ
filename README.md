# Personal HQ

A small, dependency-free daily launchpad. Run `python3 -m http.server 4173 --directory dist` and open http://localhost:4173.

Edit the HTML, CSS and JavaScript directly in `dist/`. No build step is required. Site deployment configuration lives in `.openai/hosting.json`.

Data is stored in this browser's localStorage. A fresh workspace starts empty. Export backup saves a versioned JSON file with your HQ data, preferences, and stored photo thumbnails. External files such as original photos and Obsidian notes are referenced by links and need their own backups. Import backup accepts older HQ exports and replaces current data after confirmation once the browser saves the replacement. Devices and browser profiles do not sync. External fonts are optional; system fonts work offline.

Use **Add card → Routine** in any Area. Keep general routines together in a **Routines** Area and put topic-specific routines in their own Areas. Use **Card settings → On Dashboard** to show each routine all day, during a time window, or keep it in the Area. Existing standalone routines move automatically to Routines, and their old links open the corresponding card there.

Use **History** in the top bar to open the daily log and, when configured, the selected day’s Obsidian note. An overnight routine stays on the day its window began and resets when its next window starts.

Use **Links → Add link** in a task or reminder to attach a named web or Obsidian link. In routine **Step details**, find links, Reading Rotation, and Spotify under **Additional actions**. Older shortcuts attached to steps become item links. Unassigned shortcuts are saved in a **Saved links** card on the Dashboard.

Dashboard, Areas, Pinboard, and People offer the same common cards. Notes can be untitled. In Card settings, **Width** offers **Half**, **Full**, and **Wide** where supported. Half-column cards use a full column when they need more room. **View → Compact** tightens Notes and Links and hides their title from the card while keeping it in settings and search. A populated compact Links card has **Add link** in its options. An empty card shows it on the card.

Add a **Gallery** card wherever you want photos. **View → Standard** shows an inset single photo or a grid. **Compact** shows a single photo edge to edge or multiple photos in a strip that scrolls when needed. **Frame** sets the shape for the entire Gallery. **Auto** uses original proportions for one photo and a consistent tile shape for several. The view and frame stay selected when the count changes. Click or tap a photo to open it, and use its pencil to edit its crop position or caption. Press and hold a thumbnail to reorder it. In the strip, use Card settings to add a photo.

Hover over a card to reveal its settings button on desktop, or Tab to it with the keyboard. The button stays visible on touchscreens.

Open **Media Library** in the account menu to upload and manage reusable photos. Galleries and your account picture can use the same saved preview with independent framing. Older Profile cards move to a regular **Personal** Area. To show an Area gallery on the Dashboard, pin it from the Area.

Drag a card by its top edge. The grip appears on hover. On touch, hold the same edge briefly to pick up the card. The card follows the pointer and its neighbors move to show where they’ll land. Drag over a compatible card to swap or between cards to insert. Release to use the arrangement on screen. Press Escape to cancel. Cards stay in their columns and close vertical gaps as their contents change.

Dashboard, Areas, Pinboard, People profiles, and Around NYC choose a layout based on the available board width. Narrow layouts follow the desktop arrangement until you move a card there. The phone stack shares the compact arrangement. Dashboard starts with Focus and Coming up on the left and routines on the right when both columns fit. A routine that reappears yields to cards occupying its saved spot. Each card uses its natural height. On wide layouts, the next card can fill the space beneath the shorter neighbor. See the [shared card layout](PROJECT.md#shared-card-layout) for the full rules.

Open **Appearance → Grid spacing** to set a default or choose a different spacing for the current page. The setting adjusts spacing in both directions and is included in backups.

Open **Dev → Sandbox** to compare cards, modules, dialogs, and pages side by side. Set each preview to a preset or enter a width from 200 to 1600 px. Previews use isolated sample data and the real app styles. To add a component, register its sample renderer in `dist/sandbox.js`.

### Smoke checks

From the repository root, run `node --test tests/smoke.test.cjs` with Node.js 18 or newer. The suite loads HQ's scripts in page order and uses synthetic workspaces and storage. It covers startup, onboarding, legacy migration, task creation and completion through Focus, search, pins, and backup restore and failure handling.

For layout changes, use the Sandbox Pinboard page to compare wide, compact, and 390 × 844 layouts, with the sidebar pinned and unpinned. Change Grocery list between half and full and check Photo framing and Reminders placement. Check the same layout on Dashboard and an Area. With the Spotify dock closed and open, scroll to the last action on the Dashboard and an Area and check that it can be tapped above the dock.

### Where things live

| Concern | Entry points |
| --- | --- |
| Workspace state and backups | `app.js` loads, migrates, validates, and saves the workspace. `backup.js` handles import and export. |
| Actions and daily views | `task-dates.js` finds and edits source actions. `action-schedule.js` handles one-time, daily, and weekday schedules. `today-plan.js` links actions to Focus. `daily-history.js` records completion. `upcoming.js` combines dated and repeating actions, birthdays, and NYC occurrences using per-view filters. |
| Cards and layout | `portal-cards.js` renders shared cards and `card-layout.js` arranges the shared slot grids. `dashboard.js` places Dashboard cards and resolves pins to their source. `reorder.js` handles drag input. |
| Images and account menu | `media.js` stores and migrates shared photo previews. `profile.js` edits photos and crops and migrates older Profile cards. `account.js` renders the menu and avatar. |

### Spotify

1. Open HQ at `http://127.0.0.1:4173/` or its HTTPS address. If you already use `http://localhost:4173/`, export a backup there and import it at the new address to carry your data over.
2. In the Spotify developer dashboard, create a personal app using your Premium account. Select Web API and Web Playback SDK, and add the exact redirect URI shown in **Music → Settings**.
3. Paste the app's **Client ID** into Music settings and choose **Connect Spotify**. Complete sign-in on Spotify.

The default background playlist is Spotify's *Jazz for Study*. You can choose another playlist in Music settings. Edit any task to attach a Spotify song or album. Expand the player and choose **Save to Favorites** to keep the current track. On the first save, choose Dashboard or an Area for the **Favorites** card. Choose any track on the card to play it. Use **Card settings → Move to** to move Favorites to another Area. HQ backups include favorites, task attachments, and the background playlist. Spotify sign-in is stored separately in the browser, and streaming requires an internet connection.
