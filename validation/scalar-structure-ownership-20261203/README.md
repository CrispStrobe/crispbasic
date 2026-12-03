# Scalar-structure call ownership continuation — 2026-12-03

## Code and evidence scope

The original later-argument failure in `PROCtake(s{},FNread)` retained saved
formal bindings on qualified main `327213a` and PR #67 candidate `d8b3d04`.
The current compiler continuation selects the existing pending cleanup for
scalar structure calls and releases their saved bindings/owned arguments when
evaluation or reverse binding fails. The fix preserves the existing observable
error, side effects, partial reverse binding, handler checkpoints and normal
RETURN copyback.

Local full suites began at code/test revision
`34a7e382cf0f8634cd84166f17824e71130b6377`, tree
`083866a170af942c5cf52833176b3736b15d149c`. Documentation-only follow-through
`3b88eac37fac2221c9d248c2f158d83a4f55e1ce` changed only `COMPILER.md` and
`PLAN.md` while those runs were active; its tree is
`56ee6a7ca2128de45b4d49496d73f37ed048b07f`. This record does not relabel the
runs as having started on the later documentation tree. Exact source/test Git
identities and the two-file documentation diff are preserved in `identity/`.

PR #67's implementation and histories remain prerequisites. Its independent
[final hosted evidence](https://github.com/CrispStrobe/crispbasic/blob/22f41d2157fd474398303acd7b9759ce752158ae/validation/array-data-errors-20261203/hosted-final/README.md)
records all 26 successful selected jobs and the separate trusted-policy veto
caused by an older zero-step cancelled release placeholder. Those successes
do not qualify this new compiler change. A new complete current-head/current-base
hosted gate is required for the composed continuation.

## Preserved original ownership counterexample

`scope-review/previous-ownership.json` is the earlier observation: its baseline
and candidate labels refer to qualified main and PR #67, both still affected.
`scope-review/struct-call-ownership.json` is the scalar-repair comparison, whose
baseline is PR #67 and whose candidate is the repair. The original source
bytes are unchanged across these observations. The stored reference source
SHA-256 is `78dc6cf3dd3510d2e1f8f332ec36b7f98159dd0ae3105df6b4b8e4bbfc161527`.

| Profile | Before: live allocations after 1 / 25 caught failures | Repaired: live allocations after 1 / 25 caught failures |
| --- | --- | --- |
| Native BBCSDL numeric profile | 10 / 58 | 8 / 8 |
| Binary64 profile | 10 / 58 | 8 / 8 |

The original allocation-tracking script, complete generated C, unchanged BASIC
sources and exact outputs are preserved. `identity/generated-c-identities.json`
independently checks all eight stored generated-C fixtures against emissions from
the exact PR #67 baseline and current compiler revision. These runs combine
ASan/UBSan diagnostics with independent live-allocation counts and explicitly
set `ASAN_OPTIONS=detect_leaks=0` for this host diagnostic. They are not a claim
of LeakSanitizer qualification and do not replace the required unsuppressed
hosted sanitizer test.

## Completed local validation

The complete logs and root-recorded process exit statuses are in `local-final/`.
Earlier snapshots remain in `local-interim/` and are explicitly marked as
snapshots; a terminal summary is not used to invent a process exit status.
Counts below overlap.

| Check | Result | Exit |
| --- | --- | --- |
| Source/package tests | 402 passed, zero failures/skips | 0 |
| Original workflow-policy suite | 99 passed, zero failures/skips; before the separate policy continuation | 0 |
| Focused structure suites | 222 passed, zero failures/skips | 0 |
| Native compiler/interpreter parity | 1,280 passed, zero failures/skips | 0 |
| WASM-reference compiler parity | 1,171 passed, zero failures/skips | 0 |
| Complete compiler suite | 1,307 passed, 1 failed, 35 explicit local platform/tool skips | 1 |
| Repository execution corpus | 97 programs, 170 compiled executions, 154 exact comparisons, zero failures | 0 |

The complete compiler suite **did not pass locally**. Its sole failed debugger
test reports LeakSanitizer's fatal ptrace incompatibility before debugger startup.
The test and debug/runtime implementation remain unchanged from PR #67, whose
same full-strength test passed in hosted Linux execution. The raw failure is
preserved without weakening the assertion, test or sanitizer options. Fresh
hosted full-strength execution remains required for this continuation.

`reference-builds/` retains the reused native and WASM build receipts, and
`local-final/reference-identity.json` records actual binary/module hashes and
verified source-input identities. Local differential tests execute generated
host C against the pinned native and WASM interpreter references; they do not
claim fresh generated-WASM application, Windows, CPU or physical-board execution.

## Independent semantic and policy review

`independent-review/` preserves ten additional scalar-call probes. Nine accepted
programs passed all 18 native/binary64 reference comparisons with ASan/UBSan
diagnostics. The duplicate-formal probe remains a compile refusal on both
baseline and candidate; its raw summary records that difference from the
interpreter rather than counting it as a new passing parity anchor. Eight
nontrapping/non-structure generated-C comparisons remained byte-identical.

`scope-review/merge-policy-before.log` and `merge-policy-after.log` preserve the
separate release-placeholder policy regression before and after repair, including
the original failures. The narrow policy continuation and final composed tree
will be recorded separately when integrated. This evidence checkpoint does not
claim that candidate policy code is already trusted main, clear any hold,
perform a merge, publish a release or repin a downstream consumer.

## Reproduction and integrity

`capture-manifest.json` records source path, durable destination, capture time,
byte length, SHA-256 and completion scope for every copied observation.
Original scripts retain their execution-workspace paths; relocate those paths
to exact baseline/candidate checkouts before rerunning. The committed tests at
the recorded code/test revision provide the portable reproduction routes.
