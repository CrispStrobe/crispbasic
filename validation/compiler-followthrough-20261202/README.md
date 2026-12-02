# Compiler follow-through evidence — 2026-12-02

This checkpoint preserves original failures, oracle provenance, focused test results, and independent reviews for the release-inventory, PRIVATE-string, and repeated-structure-DIM corrections. The evidence branch starts at published integration `a9ef36610b85749e411370448260c808eae7d339` (tree `11623ce88d0f31bf4146f550fb02e72bfb412032`). It is a separate evidence branch and is not intended to merge into the implementation branch.

**Local validation is complete; hosted qualification remains pending.** The frozen integration has completed the local source, workflow, vendor-export, and compiler-core runs recorded below. The compiler-core run retains one LeakSanitizer/ptrace failure and 35 explicit skips. Native/WASM compiler parity, corpus execution, and release inventory have also completed with the results below. This checkpoint does not claim completed combined qualification or an all-green compiler result. Historical PR #63 results qualify that historical candidate only.

## Frozen integration candidate

The final source candidate is `a14829f56f073ea9e76ab1f2ed212e97365e050c`, tree `6217a9e96276fcbe4d27bce431aaf2c0fbade765`, with base `7039cfc71244b340274905fa7d93f06b7da0b8d7`. Both `work/compiler-followthrough-20261202` and the existing PR #63 branch `work/debug-release-followthrough-20261202` were independently verified at this commit. `final-candidate.json` records its two parents and verified ancestry, including original candidate `47c25d2`; advancing the PR branch retains its original history.

The initial 17:26–17:27 UTC observation did not yet expose the required 26-job pull-request gate. It showed push baselines and skipped matrix placeholders. `github/final-candidate-initial-ci-snapshot.json` preserves that scheduling gap and the ready, `ci:compiler` PR state. Direct run `46933160392` was verified as a push event at the correct head. A filtered workflow-list call returned empty even for that known push run, so its empty output is preserved as an API-observation limitation. Broader qualification remains pending an actual exact-head result.

## Completed local gates on the frozen candidate

At the closing observation, **2026-12-02 17:37:10 UTC**, GitHub still exposed no
pull-request run for `a14829f`. Its 30 check runs comprised one successful push
baseline, five queued push baselines and 24 skipped matrix placeholders. The
PR timeline records the `ci:compiler` selector cycle, draft-to-ready transition,
and same-head close/reopen request, but none had yet instantiated the required
PR family. `github/final-hosted-scheduling.json` preserves the check identities,
events and queried endpoints. PR #63 remains open, ready and labeled
`ci:compiler`; its source head and main base are unchanged. The trusted policy
still requires all 26 actual current-head/current-base PR jobs. No merge,
release or downstream repin was performed.

`final/local-validation-progress.json`, the full logs, and the detailed corpus/release receipts in `final/` record completed runs at `a14829f`:

| Gate | Result | Scope |
| --- | --- | --- |
| Source tests | 402 passed, zero failed/skipped | Full source test command |
| Workflow policy | 91 passed, zero failed/skipped | Qualification and event-selection policy |
| Exact vendor export | 876 files verified; 402 tests passed, zero failed/skipped | Source tree `6217a9e9`, explicit `.github/` and `tools/` exclusions |
| Compiler core | 615 total: 579 passed, one failed, 35 explicitly skipped | Full `test:compiler` command |
| Native compiler parity | 1,019 passed, zero failed/skipped | Full native parity and controlled TIME$ anchors |
| WASM compiler parity | 910 passed, zero failed/skipped | Full compiler/WASM reference suite |
| Corpus execution | 97 programs, 170 compiled executions, 154 exact comparisons, zero failures | Full receipt also records 48 expected refusals and unavailable pin references |
| Release inventory | Passed; clean source tree; lifecycle scripts disabled | 898 package entries; empty stderr |

The sole compiler failure is the existing debug-session sanitizer test: LeakSanitizer reports a fatal error because it cannot operate under ptrace. Its test file has the same Git blob at original candidate `47c25d2` and frozen candidate `a14829f`. The complete stdout/stderr and the 35 platform/toolchain skip reasons remain in `final/final-compiler.log` and the progress receipt. This is a failed local suite with a diagnosed environment limitation, not a passing leak-sanitizer qualification. No source or test was changed to suppress it. The separate exact-Node22/npm10 release result remains 20/20 as documented below.

The full corpus receipt records 46 tracked BASIC files plus 51 reusable fixtures, 340 emitted programs, 156 interpreter executions, 170 compiled executions, and 154 exact comparisons. It also retains 48 expected subset refusals and 38 unavailable native pin references. Its declared limits remain explicit: Pico/Uno C generation is not MCU execution, portable pin comparisons do not simulate electrical circuits, the CAD robot needs external encoder input, and this audit does not execute physical hardware or a full SDL graphics/audio host. The corpus receipt records Node `v24.22.3` and the exact native/WASM binary hashes.

`final/final-release-report.json` is a source-package inventory check for existing version `0.1.0-dev.8`, not publication of a package or release. It reports 898 entries, clean Git state, and disabled lifecycle scripts.

The historical Node22 full-source diagnostic is retained separately in `environment/`: 389 tests passed and 13 assertions failed with `UNDICI-EHPA` proxy-agent warnings in stderr. Its preliminary command did not record an exact source revision, so it is not assigned to frozen candidate `a14829f`. The complete diagnostic and all 13 failing test names are preserved. It does not replace either the final passing 402-test source gate or the exact Node22/npm10 20-test release qualification.

## Source checkpoints

The paired local and published commits have identical Git trees. Publication through the GitHub API changed commit identities, not their source trees.

| Component | Local checkpoint | Published checkpoint | Tree |
| --- | --- | --- | --- |
| Original integration under review, PR #63 | `47c25d2afe2d8401ad031bc82deef652323aff51` | same | `405dddc63e7c40c7403a7b9a112e3d3a2ccba92c` |
| Release lifecycle correction | `ff1578b` | `4d04cb8ea090f8fe7e70131e31ff95bbd88a58ad` | `9459044bd68eb6670109cede64d450076fb065a6` |
| Release tests in portable CI | `9b8249a` | `38b29ef2d5979eda75f607c4b33548fcaa11aef3` | `3a5035ae47153da7d660c926c882441954c03e77` |
| PRIVATE staging correction | `d1586634b057083d049883cb93cc6ca6eddded3d` | `583a8bf9d545ba3ad47086e393ffe290ab3f2c4a` | `0927349ff6bc64a0e3375c54a49b98718fad3505` |
| Original repeated-DIM regression | `a985ad445aa225bae7b2c27bbcdfc35aaeaa96b3` | `0f5fcf97c98e981e2067f68b4161ffd59e9201aa` | `53977fbfa42f73937aab8d3b0315b0c2cba98ff1` |
| Structure preservation correction | `650a0cc2deb03e5228f7193aff5feba5dd2e0174` | `191d1f867aca9c9ee66e7f8c5de433e885d32c32` | `8c9cb3d821d529fef353e0c844f90a2b7c6e447a` |
| Expanded structure qualification | `290d5c3dd4386a22773514a0e31ad5ad6f4eaaf2` | `9311512f5f8f153d0e7b0c1113f743a33d24610e` | `9697f6cb62958527b120bba53eecba8e6a02bb1c` |
| Precise structure-member FN refusal | `ebe3d462d2a80dbd1a8874314972b6e4152a4bae` | `4d8771eb4f4b39c4e86817246d6b02fc9053ccae` | `a738549d9eb7bbe28f68b5702afeb305950149ac` |

## Remote reconciliation

`github/initial-remote-refs.txt` contains the 117 branch heads observed before this work. `github/checkpoint-remote-refs.txt` contains 121 branch heads observed after publishing integration `a9ef366`. All 117 original names and exact commit IDs remain unchanged; four new owned work branches account for the difference. `github/ref-preservation.json` records that comparison. Later owned checkpoints, including the final structure guard and this evidence branch, are outside that snapshot.

The final snapshot in `github/final-remote-refs.txt` contains 122 branches. `github/final-ref-preservation.json` verifies all 117 original branch names remain, 116 original heads are byte-for-byte unchanged, and only the existing PR #63 branch intentionally advanced from `47c25d2` to `a14829f`. The original candidate is a verified ancestor of the new candidate; main remains `7039cfc`. Five new owned branches account for the added names. The evidence branch itself advances after the snapshot is recorded.

The previous candidate remains PR [#63](https://github.com/CrispStrobe/crispbasic/pull/63), exact head `47c25d2afe2d8401ad031bc82deef652323aff51`, with base `7039cfc71244b340274905fa7d93f06b7da0b8d7`. This work preserves its source branches and the previous evidence branch.

`github/pr63-jobs-snapshot.json` records a historical observation of run `46923150875`. Its Windows ARM64 compiler job `143635906029` completed successfully; Windows x64 compiler job `143635906242` was queued and macOS x64 compiler job `143635906032` was running at that observation. These are not claims about the new implementation candidate.

## Release inventory: original failure and correction

Four selected original hosted logs in `github/` retain the actual `HOOK_RAN` assertion failure, Node/npm versions, original line numbers, and test totals. All four failed at the existing hook-suppression test with Node **22.23.5** and npm **10.9.9**. Each source gate reported 399 passing tests and one failure. The later ARM64 missing-artifact warning followed from that earlier failure; the lane had not reached its qualification step.

The unmodified npm 10.9.9 distribution was inspected and integrity-verified. Its `pacote/lib/dir.js` prepares directory packages without first checking `ignoreScripts`. The correction retains npm's real dry-run inventory and `--ignore-scripts`, selects the current Node executable as the script shell, and uses an absolute, quoted `--require` preload which exits before hook text can run. `release/npm10-diagnosis.json` preserves the relevant distribution and source-file digests, CLI configuration analysis, tested verifier/test hashes, and exact final validation command. Fetched npm implementation files are not copied into this evidence branch.

`release/release-node22-npm10-final.log` records **20/20 passing release tests, zero skips**, under the exact Node 22.23.5/npm 10.9.9 combination. Its SHA-256 is `ec93c984ec7ff169c1cb18bd07eedb1ce4830147ccbea1effedeab44e101b1e5`. The tested source files were unchanged after the run. `release/node22-provenance.json` records the verified Node distribution.

The independent adversarial receipt covers a preload path with spaces, quotes, and a backslash, plus conflicting project and environment npm configuration. Ordinary hooks and a hook beginning with `--require` stayed suppressed. A deliberately option-shaped `--eval` hook made Node reject conflicting options with exit 9 before execution, so it did not yield an inventory; the receipt preserves that fail-closed result instead of counting it as a successful inventory.

`release/historical-temp-directory-assertion-failure.log` preserves an intermediate test failure: the test originally required the entire temporary directory to be empty, but Node/npm created its unrelated `node-compile-cache`. The final test checks cleanup of the verifier's own `crispbasic-npm-cache-*` directories. Native Windows and macOS execution of the newly expanded portable CI matrix still requires the new candidate's hosted results.

## Interpreter provenance

The WASM reference was downloaded from successful PR #63 job [143612214620](https://github.com/CrispStrobe/crispbasic/actions/runs/46923687065/job/143612214620), artifact `15634485814`. The artifact identifies candidate `47c25d2` and tested synthetic merge `3a3b682a2fadffc5e9fba2a7227b472598a5af59`.

`oracles/wasm-verification.json` records the archive SHA-256, CRC verification, all ten local interpreter-build input hashes, six upstream input hashes, toolchain/license checks, and module/WASM digests. The interpreter inputs matched the current source and the previously qualified supplier. The upstream commit is `6c302988ee2a08c5f9a65fa3eb8e76bcacc6079f`; the recorded Emscripten version is 3.1.64. `oracles/wasm-smoke.json` retains the exact successful `oracle ready\r\n` output.

The original successful hosted WASM job had 225 runtime, 11 fixed interpreter, and 849 compiler/WASM passes with no skips. Its selected log excerpts and job metadata are historical provenance, not validation of the new compiler changes.

`final/input-lock-verification.json` verifies all seven tracked lock files are unchanged between original candidate `47c25d2` and frozen candidate `a14829f`, and all ten recorded WASM interpreter build inputs still match the qualified artifact. The corpus used the exact native/WASM hashes in that receipt.

The locally built native reference uses the same pinned upstream commit, GCC 14.2.0, and NASM 2.16.03. `oracles/native-build.json` records its binary SHA-256 and build configuration. This branch stores provenance and text receipts; it excludes interpreter binaries, downloaded archives, and upstream source copies.

## PRIVATE string bindings

`private/private-before-after.json` preserves the two original source programs and their exact results. At `47c25d2`, a duplicate nonempty string declaration incorrectly entered the body, while both interpreters raised error 31. The original trapped-error case printed `xx` in compiled output while both interpreters printed `x`. The corrected compiler reproduces the reference error and partial-binding behavior for both numeric profiles.

The author logs record **51 native-oracle tests, 51 WASM-oracle tests, and 30 core/ownership tests**, all passing with no skips. `private/private-independent-review.json` records **30 additional successful executions**: five independently authored programs through both interpreters, both ordinary compiled profiles, and both compiled profiles under ASan/UBSan.

The independent review found no blocker in the linear reverse staging walk, retained string snapshots, array/structure slot discrimination, error-31 mapping, or partial-entry cleanup across error unwinding. The review specifically exercised mixed bindings, caller handlers, RETURN string formals, duplicate empty strings, and reentry. Its sanitizer runs used `detect_leaks=0`, matching the existing local limitation; they are not a new LeakSanitizer qualification.

## Repeated structure DIM and the fresh-layout FN boundary

`structure/original-private-struct-repeat-dim.json` is copied from the previous evidence commit `67836831557eaa374d3ed0ed92c0177bc0f7e726`. `structure/structure-before-fix.log` retains the original compiled `x` versus reference `xx` failure. First-fix native and WASM logs each record 20 passes; the later pre-boundary logs record **166 oracle tests plus six core/ownership tests**, all passing without skips. These are historical intermediate results, not the final combined total.

Further independent review found an existing interpreter/compiler boundary when a user FN runs during construction of structure member layout, including member-array bounds and nested prototype indexes. Even pure FN bodies can corrupt later member access in the pinned interpreters; handled constructor reentry exposed additional discrepancies. The original source programs and their errors remain in `structure/structure-bound-review.json`, its JSONL companion, and `structure/independent-review/receipt*.json`. These historical receipts deliberately include failures and mismatches.

`receipt-baseline-both.json` proves that both original reentry sources already differed at exact compiler base `47c25d2`. `receipt-contexts.json` separates 16 programs across four routes: eight outer-dimension/root-prototype-index contexts matched; eight member-layout contexts were unreliable. The final compiler refuses user FN calls specifically inside member declarations. Outer dimensions and root prototype indexes remain supported. The original throwing-FN fixtures are retained as refusal cases, while accepted evaluation-order tests use explicit arithmetic errors.

`structure/independent-review/receipt-refusal-final.json` records 32 final independent checks against parser blob `4e8a5922` and runtime blob `33758e3f`: 16 source-mapped refusals and 16 accepted emissions byte-identical to earlier passing executions. The author then recorded **189/189 affected structure/refusal/core tests, zero skips**, at local `ebe3d462` / published `4d8771eb`, in `structure/structure-boundary-final.log`. This includes the all-34-target refusal gate. The earlier `structure-boundary-focused.log` retains its 20-pass/one-failure test run: a numbered-source diagnostic was expected at column 21 instead of the observed correct column 19. The test expectation was corrected before the 189-test run.

## Integrity and interpretation

`source-copy-manifest.json` records the original SHA-256 and stored SHA-256 for each copied local receipt. Absolute scratch/home prefixes are replaced by `<workspace>` or `<home>` where necessary; GitHub log excerpts use `<runner-home>`. Source programs, result bytes, diagnostics, and failures are retained. The npm diagnosis also replaces references to omitted local npm-source copies with their distribution paths and digests.

`SHA256SUMS` covers every file in this directory except itself. The evidence intentionally distinguishes original failures, intermediate results, focused final results, and historical hosted results. The final integrated source identity and completed local oracle/corpus results are recorded above; a later receipt must establish actual hosted qualification before broader qualification can be claimed. `evidence-publication-checkpoints.json` records the previously published evidence commits and independently verified identical local/remote Git trees.
