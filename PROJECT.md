# Personal HQ — living project notes

## Principles
Reduce friction between intention and action. Complement Obsidian. Keep maintenance low. Prefer daily usage over speculative features.

## First version
Home priorities and tasks, eight editable life areas, per-area tasks, daily routine definitions and completion, external resources, lightweight notes, add/delete areas, JSON backup and restore, browser-local persistence and responsive layout.

## Decisions
- Buildless HTML/CSS/JavaScript: no dependencies or backend needed for this first version.
- Priorities are a separate list from next actions; both persist until manually removed.
- Routine completion keys use the browser's local calendar date. Definitions persist across days.
- Seed routines are illustrative and editable. Personal tasks start empty.
- Browser storage is the data source; private hosting does not imply cross-device sync.
- Export/import supplies manual portability. Import replaces current contents after confirmation.

## Limitations and next steps
No calendar integration, Obsidian deep links, cloud sync, resource grouping, item reordering or task scheduling. Resource editing supports http/https links. Data is not encrypted by the application. Use the app for two weeks before extending the model. Next: refine portal contents from real usage and decide whether sync is needed.

## Sidebar controls
Desktop sidebar can be hidden, temporarily opened, or pinned open. Preferences persist separately from content backups. Unpinned navigation closes after choosing a destination, clicking the backdrop, or pressing Escape. Mobile uses a closed-by-default drawer and preserves desktop pin preference.

## UI refinement
Unified panel spacing and responsive grid breakpoints; bounded content width; improved wrapping, focus rings and touch targets. Sidebar now slides rather than toggling display, with inert hidden content and a fading overlay. Navigation-only entrance animation avoids replaying motion on every task change. Dialog, card and toast transitions honor reduced-motion preference. Visual browser verification remains pending environment support.
