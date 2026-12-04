# Frozen style reference

These computed-style/geometry snapshots were captured from saved Site v50, source
`36d2a13a94d32b57e79cab7f0261165310cbd4b7`, in Chrome on macOS. They are independent
of the candidate styles. All contexts use synthetic workspaces, blocked external
requests, a fixed date and reduced motion. The Node fixture and browser use the same
calendar day so labels and due dates render consistently. The matrix covers six palettes × two
modes, card/Dev/History/settings controls, hover and keyboard focus, four layout
widths × both sidebar preferences, and forced colors. The candidate compares against
the frozen references at 1000, 1001, and 1440 px. The intentional phone redesign is
covered by the mobile production checks, and the original 390 px captures remain
available as design history. Existing browser tests own save/cancel/validation/drag/storage behavior.

Run `npm run test:styles` against a normal production build. Missing references
fail; this command cannot update them. Source styles and the independent frozen
reference must never be changed in the same refactoring checkpoint.

To reproduce the original reference, extract the verified v50 archive into
`.migration/v50` so its `dist/index.html` is present, then run:

```sh
HQ_STYLE_REFERENCE=1 npx playwright test --config playwright.styles.config.ts --update-snapshots
```

Use only the preserved v50 artifact for that command. The archive's Sites content
hash is recorded in MIGRATION.md. A browser/OS/font change requires review of the
difference; never accept a new candidate merely by updating its expectations.
