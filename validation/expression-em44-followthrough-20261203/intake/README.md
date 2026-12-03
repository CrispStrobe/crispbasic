# Hosted qualification intake — December 3, 2026

Main observed: d9d2bca72dffa72494dcc6e4711b8d82bd0e1c63. Read-only inspection; no retries, labels, comments or integration mutations were performed.

## PR 72 — 922e49eda9bb80baedc3c45d9f947145b1ef601d

14 of 26 required jobs succeeded. Their raw logs were preserved and all 14 initial checkout records passed the repository checkoutShaFromLog parser, identifying test merge 9744f3b61eac4a1e725fccbe2f056414589389aa. Its GitHub commit message names head 922e49e into d9d2bca. The remaining selected jobs are queued: Native x64 (144089578909), wasm (144089578999), imported-history (144089579108). Nine dependent jobs have not been created. No current executed failure is present, and this is not a complete qualification.

Selected runs: CI 47059033822; CPU 47059034042; SDL 47059033827; Windows WASM 47059033858. All eight SDL jobs, two CPU jobs and the Windows WASM job succeeded. CI source, board-targets and Native arm64 succeeded.

## PR 73 — 7d3d6370862513012b6d1232331fcb354ccf403d

CI 47072097978: source passed, imported-history and board-targets queued. Compact 47072098009, job 144133840821, remains in progress. Only ci:compact is requested in the PR body. The trusted integration policy requires ci:compiler or ci:full for non-Markdown changes; compact qualification is additional and cannot substitute for that requirement. A composition containing this target and PR 72 needs the 26 compiler jobs plus the compact job on the new exact head/base. No current executed failure observed.

## Other open components

PR 68 has all 26 compiler jobs successful at its own head (CI 47047060007, CPU 47047060038, SDL 47047059969, Windows 47047060040). PR 70 likewise has 26 latest jobs successful (CI 47052302419, CPU 47052302335, SDL 47052302485, Windows 47052302326). This audit did not download every checkout log for those older heads, so their job metadata is not relabeled as complete current-base proof. Their changes already belong to PR 72 and should not be independently integrated ahead of the composition without fresh base qualification.

PR 69 and documentation PR 71 have successful baseline source/history/catalog executions. Label-triggered later runs skip source; original same-head source successes remain visible in runs 47047198279 (69) and 47058031931 (71). No compiler qualification was selected for 69's isolated head.

## Original Linux SDL failure

The preserved PR 70 failed job 144066990594 checked out merge 520efb87382b5a491c1fd7aabb539c4152839666. It failed tests/bundle-sdl.test.mjs at embedded ON ERROR trap keeps batch lifetime: direct runtime exit was 0, embedded application exit 1, and embedded stdout/stderr were empty. The BASIC source was ON ERROR PRINT "CAUGHT=";ERR:END followed by ERROR 123,"expected". Surrounding fixtures passed.

PR 72 Linux SDL job 144089564790 passed that unchanged test and all compiled graphics checks at exact merge 9744f3b6. Tests, SDL bundler/launcher and interpreter build inputs did not change between 47be323 and 922e49e. This establishes a successful fresh execution, not a diagnosis of the original failure; do not describe it as fixed or harmless flakiness.

Raw logs, metadata and checkout-proofs.json are siblings of this report. Source code and remote state were not modified by this review.
