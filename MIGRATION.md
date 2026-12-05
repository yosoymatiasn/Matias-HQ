# Matias HQ React migration and release record

## Current release

**Site v65** went live on December 5, 2026, at 4:42 p.m. Eastern. The follow-up keeps rejected local drafts exportable, makes storage warnings visible alongside Undo, and commits incoming sync copies before displaying them. Open History reflects ordinary changes from another tab. Cards, tabs, checklists, and Focus priorities support keyboard reordering. Skip to content and the sign-in focus handoff improve navigation. Gallery excludes preview bytes from repeated comparisons, Search normalizes fields once per opening, Media Library loads on demand, and site icons use initials unless explicitly enabled. [Open Matias HQ](https://matias-personal-hq.yosoymatiasn.chatgpt.site)

**Access check.** The Site remains public with the existing password sign-in configuration. The hosted app, manifest, Media Library, and Sandbox assets matched the tested build. Both affected v63 URLs still returned HTTP 404. A disposable phone-width browser verified keyboard navigation, the password entry form, and Media Library loading on open.

**Rollback target.** Use v64 at the same origin and with the existing sync backend. Earlier versions include the removed personal seeds. [Sync cutover and rollback](SYNC.md#real-data-cutover-and-rollback)

**Outstanding verification.** Physical iPhone History, check-in, and Spotify playback checks remain open. Continue the existing Home Screen spacing, sync, card moves, and Checklist acceptance checks. [History](https://trello.com/c/QTl2WCKE) · [Check-ins](https://trello.com/c/GsOJax8w) · [iPhone Spotify](https://trello.com/c/1kUw0nMm) · [Mobile layout](https://trello.com/c/C9xrpm6H) · [Sync](https://trello.com/c/44M2Xy4t) · [Card moves](https://trello.com/c/ey6O3lBt) · [Checklists](https://trello.com/c/gsQxl68k)

### Verified release artifacts

| Site version | Source commit | Saved version ID | Deployment ID |
| --- | --- | --- | --- |
| v65 | `bd7d52880924dbb3b00272df1a07fd42edd72b2a` | `appgprj_6b0c5e605d908191b4cbaaa10420c11a~appgver_4ebe7b5b74c48191ba1ac45ffe9cc945` | `appgdep_6b14855b204c819181fef4392c28cade` |
| v64 | `890ff500561d514c244b5d0b7bb68ba24671fa4a` | `appgprj_6b0c5e605d908191b4cbaaa10420c11a~appgver_3e5d84d62594819191ace6109bd83b54` | `appgdep_6b147fe7e8188191a322735060586951` |
| v63 | `4a576ac28c683f9c213fdd573b4d33a823c7f366` | `appgprj_6b0c5e605d908191b4cbaaa10420c11a~appgver_5d01f67125f0819193e8ecdd878d27cf` | `appgdep_6b147582a60481919ff2fadf264dffd0` |
| v62 | `a83d615a7af351cace2de7f9c2a3ac5fbd9abba3` | `appgprj_6b0c5e605d908191b4cbaaa10420c11a~appgver_9f3fe93e6ce48191a01ce96a230a5e59` | `appgdep_6b146b7a5a388191a5d0b701837874e2` |
| v61 | `6025c00024d1b2918e3d343b33e47ca4808bac15` | `appgprj_6b0c5e605d908191b4cbaaa10420c11a~appgver_cd581d7019d481918a9ff1d705aa66e8` | `appgdep_6b145b3b71488191a3902c5c0ba32d0d` |
| v60 | `34eaef3ddca00101be1f604cffb48c5794790245` | `appgprj_6b0c5e605d908191b4cbaaa10420c11a~appgver_e634c573f5ec8191a84414f93a0ac723` | `appgdep_6b1456df4e04819198e346394c773cb5` |
| v59 | `3c6678e03907aab93a4ee94bdb3405611a896b3e` | `appgprj_6b0c5e605d908191b4cbaaa10420c11a~appgver_faf0f4f31bcc81918a709534550b1d17` | `appgdep_6b1393abde8c81919a66e139eb058b35` |
| v58 | `ad32e586bbac5ff1baf087b5f4b5cd120518f4f7` | `appgprj_6b0c5e605d908191b4cbaaa10420c11a~appgver_abd283dd0bf08191a4af1c4ea2a0bedd` | `appgdep_6b138185a514819186b8709b587457fb` |
| v57 | `8ce76be466359c5260cedf6b661f66bd4f93f763` | `appgprj_6b0c5e605d908191b4cbaaa10420c11a~appgver_90391cc196cc81918c45c0053c6a4099` | `appgdep_6b13532405848191a8e768341766769d` |
| v56 | `7e43380ac8b37dbff56a62105b73b8c3795a01ac` | `appgprj_6b0c5e605d908191b4cbaaa10420c11a~appgver_f45785316e3881919e8577af9607bfb0` | `appgdep_6b1341d684948191a38afb609f243b54` |
| v55 | e47c830b9ff2f7c7d65eb4877f8e6f0d9132f370 | appgprj_6b0c5e605d908191b4cbaaa10420c11a~appgver_480acf57f3588191afd1ec52df5e309b | appgdep_6b133e0af0e08191af11b61886325059 |
| v54 | `d1e680f5d7fc38125df807e5f4ed90c541484b6b` | `appgprj_6b0c5e605d908191b4cbaaa10420c11a~appgver_a45d9e1d5c548191ab9938565027853e` | `appgdep_6b133896e82c81918052aeebeaec9e18` |
| v53 | `4afa18ecc14e9689779cf83320be6a07ab5daf1a` | `appgprj_6b0c5e605d908191b4cbaaa10420c11a~appgver_d6855e9354b081918285f15ad5e0eb40` | `appgdep_6b122a1ae98081919d220a5f3977036f` |
| v52 | `136085f65e8b08ef9a509709928041121afbd10e` | `appgprj_6b0c5e605d908191b4cbaaa10420c11a~appgver_ad0b659f76d08191bb91b0176662a4a3` | `appgdep_6b11c089a0548191b8bb4af6f5029b70` |
| v51 | `52b27484599fabd2082b28b69831bc32bad8f7aa` | `appgprj_6b0c5e605d908191b4cbaaa10420c11a~appgver_48de58eaf8648191bf38b39342f3ec7f` | `appgdep_6b119ddde24081918f3415c226e841df` |

- **v65.** Archive `../release-archives/hq-v65-audit-follow-up-candidate.tgz`. Local gzip SHA-256 `035b45babff0e4cb0e3cc3e8106d2a112803db90e0755482e533261194c90783`. Sites content hash `sha256:e54460b71ca3e8c85f8179367ad9a0edd75cecb23573fa4ac00bf7fa4337f8ab` (2,007,040 bytes). Passed 290 logic, 485 browser cases across the full run and focused reruns, 22 production, and 19 frozen-style checks. The disposable Supabase database and two-browser sync checks passed separately.
- **v64.** Archive `../release-archives/hq-v64-privacy-candidate.tgz`. Local gzip SHA-256 `e36dd09918a1cdc2200a19b5841ba6dcefaa1fd9806e5a64cbd6facf5f4f89a9`. Sites content hash `sha256:6e33821377adeba1d058ea32fcf4e82c2e2a6efe8d65d94940eafe705845b6cc` (1,996,800 bytes). Logic, lint, and formatting passed. Browser coverage passed across 478 sync-configured checks and four local-only layout checks. All 21 production checks passed on the configured build. The v63 asset check and synthetic legacy backup round trip passed.
- **v63.** Archive `../release-archives/hq-v63-workspace-replacement-and-disclosures-candidate.tgz`. Local gzip SHA-256 `74ea4bddb0e81f3b3da5c4266770d2f8a87f8692d4ac61f5bf41eee5ecd3cd31`. Sites content hash `sha256:bc96638d39ee38e2e086828f832d70635599513309dfa6fd9b655ba6fca6c428` (2,007,040 bytes). Passed 288 logic, 482 built-browser, 21 production, and 19 frozen style checks. The real local Supabase database and two-browser conflict, offline recovery, and backup restore checks passed separately. Hosted smoke matched the application, CSS, sync bundle, and manifest bytes and verified password mode, Sidebar and NYC chevrons, and a cross-tab restore in disposable Chrome contexts.
- **v62.** Archive `../release-archives/hq-v62-check-in-layout-candidate.tgz`. Local gzip SHA-256 `94038951f6cba732ac66fc9b5919d396f3eec21242796a45a3ce47358ec8418d`. Sites content hash `sha256:b1b7b85d9ac715365f352a1048b2a4313147aac754b572007821e6ac117d7353` (1,996,800 bytes). Passed 283 logic, 481 built-browser, 20 production, and 19 frozen style checks. The focused Check-in layout test also passed under Vite development. The opt-in Supabase tests were skipped. Hosted smoke matched the entry, stylesheet, sync module, and manifest to the candidate and verified title wrapping and answer persistence at 480 px in a disposable Chrome workspace.
- **v61.** Archive `../release-archives/hq-v61-history-check-ins-candidate.tgz`. Local gzip SHA-256 `6d17c231b0828b74f2aad98f501d3f58c27a6e29c7fc20ac3d42142af72d9836`. Sites content hash `sha256:cd964badc3cfce5e292803da6bad66a84e7e8cf901abf7f73ad5830d1d780c10` (1,996,800 bytes). Passed 283 logic, 480 built-browser, 20 production, and 19 frozen style checks. The opt-in Supabase tests were skipped. Hosted smoke verified exact entry, stylesheet and sync asset bytes, the app manifest, and the History, check-in note, and backfill flows in disposable desktop and phone-width browser contexts.
- **v60.** Archive `../release-archives/hq-v60-spotify-resume-candidate.tgz`. Local gzip SHA-256 `3d2c380abb491208a79a29983806db7a429ca0cac061e485d8665ec1453cec3a`. Sites content hash `sha256:79de942aca1db84811788cd1175b97a8e7cf4e3bb3293cf76cb1803aca25585f` (1,935,360 bytes). Passed 283 logic, 477 built-browser, and 20 clean-production checks, plus lint, typecheck, and formatting. One opt-in local Supabase check was skipped in each of the logic and browser suites. Verified older album bookmarks, legacy backup imports, and old Sandbox links. In a disposable Chrome workspace, live Spotify resumed the Marvin Gaye bookmark at 0:37, saved progress on the next track, and continued playback after HQ marked the album finished. The hosted Dashboard, exact bundle, launcher, dock, and sync menu were verified after publishing.
- **v59.** Shipped broader card moves across boards, consistent Checklist defaults and item focus, and grouped completed items in History. Archive `../release-archives/hq-v59-checklists-history-candidate.tgz`. Sites content hash `sha256:925431723fc9ff5ece48766b84c0e733456c5b485a79e8c193132ad416100cd9` (1,935,360 bytes). Lint, type checks, formatting, 283 logic checks, 476 browser checks and 20 production checks passed. The browser total includes the corrected Pinboard Upcoming pinning test rerun. Two opt-in local Supabase checks were skipped. A disposable hosted browser verified the matching assets, a Pinboard-to-Area card move after reload, Checklist defaults and item focus, and grouped History on busy and quiet past dates.
- **v58.** Added Area-to-Area card moves. Archive `../release-archives/hq-v58-card-moves-candidate.tgz`. Sites content hash `sha256:8dbe169ba0cc8f9163008afa3c0f053d13704b6fa1a60b88682a190b6b6141d1` (1,935,360 bytes). The live bundle and hosted Sandbox card move were verified.
- **v57.** Archive `../release-archives/hq-v57-iphone-spacing-candidate.tgz`. Sites content hash `sha256:a0eb4e6624cd7723807682e9c5d3d21622554b14f2110c1860b1c2d5bb506f1d` (1,925,120 bytes). Passed 279 logic, 467 built-browser, 20 production, and all 19 frozen style checks. The separate opt-in Supabase fixture scenarios were skipped.
- **v56.** Archive `../release-archives/hq-v56-weather-navigation-candidate.tgz`. Sites content hash `sha256:e8b13b3754b0026e679099558aeb0b041811f92e079cdd74454b0b743cbb9b3d` (1,925,120 bytes). Passed 279 logic, 467 built-browser, 17 production, and all 19 frozen style checks. The separate opt-in Supabase fixture scenarios were skipped.
- **v55.** Archive `../release-archives/hq-v55-pwa-dashboard-candidate.tgz`. Sites content hash `sha256:e35245b4088eb06597905593caf160111dd22f03b31999e5f2bcfbdd02961a7e` (1,925,120 bytes). All 17 production checks and 467 built-browser checks passed. One built-browser opt-in sync scenario requires the separate Supabase fixture. The six reported frozen layout mismatches came from generating sample due dates with the host clock while the browser used December 2. Aligning both clocks restored all 19 comparisons against the original snapshots.
- **v54.** `../release-archives/hq-v54-sync-candidate.tgz` contains the verified production sync build. Sites content hash `sha256:736eef76023ea08127007ba813dbb51f99d327a4f57aaec6ee0aa07859a6f07f` (1914880 bytes).
- **v53.** `../release-archives/hq-v53-mobile-candidate.tgz` contains ten files that match the tested build and hosting manifest. Gzip SHA-256 `7211a1a3aa87a44a0eaf852a3bb208e0d71448c649878ff30855c45297d8c6f7`. Sites content hash `sha256:d75f9874aa6bb21a263bd296176fafe4cdfc035a835fa8745d0ca643a7266cce` (1,873,920 bytes). Local logic, affected browser, clean production, frozen desktop style, lint, typecheck, and formatting checks passed.
- **v52.** Deployed December 3 at 19:18 UTC with future Focus planning, Check-ins cards, Gallery position controls, and startup recovery. `../release-archives/hq-v52-candidate.tgz` contains ten files that match the tested build and hosting manifest. Gzip SHA-256 `7f25dead8be3581dab620e5f73d79ed1be47392845773969a8c1594292885755`. Sites content hash `sha256:e1cf0bc7f62215dd010e28c516504dbb919494571fe96355dbe0e6a65948c716` (1,853,440 bytes). Local logic, browser, clean production, and frozen style checks passed. Hosted smoke covered the Dashboard, Manage Areas, navigation, and the Check-ins Add card option.
- **v51.** Deployed December 3 at 16:50 UTC. This release consolidated React components, service boundaries, and CSS ownership. `../release-archives/react-consolidation-candidate.tgz` contains ten verified files. Gzip SHA-256 `66ba1eca5cf09e55e080c958338b906ad3d530fe842beaa23135a8219ca5c997`. Sites content hash `sha256:77854a5f61363e98584e39d7d468d51619651df24d2f8d653837b2e419366fc7` (1,822,720 bytes). The local suites, opaque Sandbox checks, and a same-origin rollback rehearsal passed. [Consolidation tracker](https://trello.com/c/Pueqnlsp)

Sites normalizes the uploaded archive separately from the local gzip file. The two hashes identify different representations of the release.

### Publishing a candidate

Build from the reviewed source with `npm run build` and apply the [release checks](AGENTS.md#verification-and-release). Package the tested `dist/` assets and `.openai/hosting.json` for the existing project. Store the archive in `../release-archives/`. Verify the archive contents match the tested files and preserve the current Site audience. Publish with explicit approval, then record the source commit, saved version, deployment result, and outstanding hosted checks before updating the release summary.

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

**Frozen v50 style reference.** Saved Site v50, source `36d2a13a94d32b57e79cab7f0261165310cbd4b7`, was saved without deployment. Its archive is `../release-archives/react-cleanup-candidate.tgz`. Sites content hash `sha256:e98aa677fd46471026bad7e9eeb8b815024bcbd032a76179c29cbf1eb39c24e8`. The checked-in desktop snapshots use that independent reference. The mobile production suite covers the intentional v53 phone layout. [Style reference procedure](tests/styles/README.md)

For the complete dated audits, milestone checks, release evidence and earlier product notes, use the repository snapshot immediately before this cleanup.

```sh
git show b0b88b42:MIGRATION.md
git show b0b88b42:PROJECT.md
```
