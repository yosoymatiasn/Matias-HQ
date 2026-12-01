# Personal HQ

A small, dependency-free daily launchpad. Run `python3 -m http.server 4173 --directory dist` and open http://localhost:4173.

Edit the HTML, CSS and JavaScript directly in `dist/`. No build step is required. Site deployment configuration lives in `.openai/hosting.json`.

Data is stored in this browser's localStorage. A fresh workspace starts empty. Export backup saves a versioned JSON file with your HQ data, preferences, and stored photo thumbnails. External files such as original photos and Obsidian notes are referenced by links and need their own backups. Import backup accepts older HQ exports and replaces current data after confirmation once the browser saves the replacement. Devices and browser profiles do not sync. External fonts are optional; system fonts work offline.

Use the plus beside **Daily rhythm** to add a standalone routine. Its card settings control when it appears on the Dashboard. You can also add Routine cards inside Areas and give each its own Dashboard schedule.

Use **History** in the top bar to open the daily log and, when configured, the selected day’s Obsidian note. An overnight routine stays on the day its window began and resets when its next window starts.

Use **Links → Add link** in a task or reminder to attach a named web or Obsidian link. In routine **Step details**, find links, Reading Rotation, and Spotify under **Additional actions**. Older shortcuts attached to steps become item links. Unassigned shortcuts are saved in a **Saved links** card on the Dashboard.

Dashboard, Areas, Pinboard, and People offer the same common cards. Notes can be untitled. Notes, single photos, tasks, routines, and links share the **Width** setting. Half-column cards use a full column when they need more room.

Open **Media Library** in the account menu to upload and manage reusable photos. A photo card, gallery, or account picture can use the same saved preview with its own framing. Older Profile cards move to a regular **Personal** Area. To show a gallery on the Dashboard, pin its card from the Area.

Hold a card by its heading and drop it into a highlighted open slot. Drop near the top or bottom of another card to insert before or after it. The center swaps cards when both fit. Dashboard, Areas, Pinboard, People profiles, and Around NYC remember positions separately for wide and narrow screens. The Dashboard starts with Focus and Coming Up on the left and routines on the right at desktop widths. A routine that becomes visible uses its saved spot or the nearest fitting space. Side-by-side half-width cards in the same column always match heights. Cards pack upward within their lanes after a move. A drop into a short gap can push down the cards it overlaps.

Open **Appearance → Grid spacing** to set a default or choose a different spacing for the current page. The setting adjusts spacing in both directions and is included in backups.

Open **Dev → Sandbox** to compare cards, modules, dialogs, and pages side by side. Set each preview to a preset or enter a width from 200 to 1600 px. Previews use isolated sample data and the real app styles. To add a component, register its sample renderer in `dist/sandbox.js`.

### Smoke checks

From the repository root, run `node --test tests/smoke.test.cjs` with Node.js 18 or newer. The suite loads HQ's scripts in page order and uses synthetic workspaces and storage. It covers startup, onboarding, legacy migration, task creation and completion through Focus, search, pins, and backup restore and failure handling.

For layout changes, check a 390 × 844 viewport separately. With the Spotify dock closed and open, scroll to the last action on the Dashboard and an Area and check that it can be tapped above the dock.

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
