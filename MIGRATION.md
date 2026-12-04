# Matias HQ React migration and release record

## Current release

**Site v54** went live on December 4, 2026, at 5:03 p.m. Eastern. This release adds opt-in workspace sync to everyday HQ. Until the owner chooses **Upload this workspace**, the app opens the saved browser-local copy. [Open Matias HQ](https://matias-personal-hq.yosoymatiasn.chatgpt.site)

**Access check.** The Site remains public. The separate production database requires the owner's sign-in for reads and writes. Signed-out requests and a disposable signed-in account were denied both actions. Live asset references and bytes matched the saved build. The production workspace was empty at revision zero after deployment.

**Rollback target.** Use saved **v53** at the same origin. Before rolling back after the first upload, export the latest synced copy. The v53 build opens the pre-sync browser copy, so use the verified latest export to carry forward newer changes if needed. [Sync cutover and rollback](SYNC.md#real-data-cutover-and-rollback)

**Outstanding verification.** The owner will connect the Mac and iPhone and verify the initial workspace and the first cross-device edit. The existing mobile and Spotify checks remain on their Trello cards. [Mobile and hosted editing](https://trello.com/c/C9xrpm6H) · [iPhone Spotify](https://trello.com/c/1kUw0nMm)

### Verified release artifacts

| Site version | Source commit | Saved version ID | Deployment ID |
| --- | --- | --- | --- |
| v54 | `d1e680f5d7fc38125df807e5f4ed90c541484b6b` | `appgprj_6b0c5e605d908191b4cbaaa10420c11a~appgver_a45d9e1d5c548191ab9938565027853e` | `appgdep_6b133896e82c81918052aeebeaec9e18` |
| v53 | `4afa18ecc14e9689779cf83320be6a07ab5daf1a` | `appgprj_6b0c5e605d908191b4cbaaa10420c11a~appgver_d6855e9354b081918285f15ad5e0eb40` | `appgdep_6b122a1ae98081919d220a5f3977036f` |
| v52 | `136085f65e8b08ef9a509709928041121afbd10e` | `appgprj_6b0c5e605d908191b4cbaaa10420c11a~appgver_ad0b659f76d08191bb91b0176662a4a3` | `appgdep_6b11c089a0548191b8bb4af6f5029b70` |
| v51 | `52b27484599fabd2082b28b69831bc32bad8f7aa` | `appgprj_6b0c5e605d908191b4cbaaa10420c11a~appgver_48de58eaf8648191bf38b39342f3ec7f` | `appgdep_6b119ddde24081918f3415c226e841df` |

- **v54.** `../hq-v54-sync-candidate.tgz` contains the verified production sync build. Sites content hash `sha256:736eef76023ea08127007ba813dbb51f99d327a4f57aaec6ee0aa07859a6f07f` (1914880 bytes).
- **v53.** `../hq-v53-mobile-candidate.tgz` contains ten files that match the tested build and hosting manifest. Gzip SHA-256 `7211a1a3aa87a44a0eaf852a3bb208e0d71448c649878ff30855c45297d8c6f7`. Sites content hash `sha256:d75f9874aa6bb21a263bd296176fafe4cdfc035a835fa8745d0ca643a7266cce` (1,873,920 bytes). Local logic, affected browser, clean production, frozen desktop style, lint, typecheck, and formatting checks passed.
- **v52.** Deployed December 3 at 19:18 UTC with future Focus planning, Check-ins cards, Gallery position controls, and startup recovery. `../hq-v52-candidate.tgz` contains ten files that match the tested build and hosting manifest. Gzip SHA-256 `7f25dead8be3581dab620e5f73d79ed1be47392845773969a8c1594292885755`. Sites content hash `sha256:e1cf0bc7f62215dd010e28c516504dbb919494571fe96355dbe0e6a65948c716` (1,853,440 bytes). Local logic, browser, clean production, and frozen style checks passed. Hosted smoke covered the Dashboard, Manage Areas, navigation, and the Check-ins Add card option.
- **v51.** Deployed December 3 at 16:50 UTC. This release consolidated React components, service boundaries, and CSS ownership. `../react-consolidation-candidate.tgz` contains ten verified files. Gzip SHA-256 `66ba1eca5cf09e55e080c958338b906ad3d530fe842beaa23135a8219ca5c997`. Sites content hash `sha256:77854a5f61363e98584e39d7d468d51619651df24d2f8d653837b2e419366fc7` (1,822,720 bytes). The local suites, opaque Sandbox checks, and a same-origin rollback rehearsal passed. [Consolidation tracker](https://trello.com/c/Pueqnlsp)

Sites normalizes the uploaded archive separately from the local gzip file. The two hashes identify different representations of the release.

### Publishing a candidate

Build from the reviewed source with `npm run build` and apply the [release checks](AGENTS.md#verification-and-release). Package the tested `dist/` assets and `.openai/hosting.json` for the existing project. Verify the archive contents match the tested files and preserve the current Site audience. Publish with explicit approval, then record the source commit, saved version, deployment result, and outstanding hosted checks before updating the release summary.

## React migration history

The original buildless app became a React, TypeScript and Vite app in verified slices. The migration kept the existing routes, visual behavior, IDs, recurrence rules, and v1 workspace format. Operational guidance, the source map, and the current compatibility contract live in [AGENTS.md](AGENTS.md).

| Checkpoint | Reference |
| --- | --- |
| Pre-React reference and initial smoke tests | `a8589b5`, saved Site v48, and local recovery archive `.migration/baseline-a8589b5.tar` |
| Explicit ES modules and typed recurrence, storage and inline edits | `f5ffefb`, `5d6270a` |
| React composition for boards, pages and Around NYC | `307f0f0`, `e6f821c`, `2c7f189` |
| Typed workspace, persistent React root and verified architecture cleanup | `5a46dbd` and saved Site v50 |
| CSS and component consolidation | `630cc38` and deployed Site v51 |

The same-origin compatibility rehearsal loaded React-written changes in v48 and reopened v48-written changes in React, including unknown fields. This was a migration test using a disposable workspace. The current release rollback target is recorded above.

**Frozen v50 style reference.** Saved Site v50, source `36d2a13a94d32b57e79cab7f0261165310cbd4b7`, was saved without deployment. Its archive is `../react-cleanup-candidate.tgz`. Sites content hash `sha256:e98aa677fd46471026bad7e9eeb8b815024bcbd032a76179c29cbf1eb39c24e8`. The checked-in desktop snapshots use that independent reference. The mobile production suite covers the intentional v53 phone layout. [Style reference procedure](tests/styles/README.md)

For the complete dated audits, milestone checks, release evidence and earlier product notes, use the repository snapshot immediately before this cleanup.

```sh
git show b0b88b42:MIGRATION.md
git show b0b88b42:PROJECT.md
```
