# Independent scalar structure cleanup review — 2026-12-03

Candidate: `66702a9752eaadaca0d5d6897bb91c6982ac85bc` (PR #68).
Baseline: `d9d2bca72dffa72494dcc6e4711b8d82bd0e1c63` (actual main/#67).

## Result

No blocker or new regression found in the scalar-structure cleanup change. Both call-site staging and callee binding select the same existing pending-ownership path. Existing reverse binding, saved-formal discard, LOCAL checkpoints, normal RETURN restoration and nontrapping output are preserved in this review's scope. This review is local evidence and does not replace the required hosted integration gate.

## Preserved validations

- `oracle-input-check.json`: 22 input/artifact identity checks succeeded. All WASM local build inputs and both binary/module hashes match their recorded build receipt. The native executable SHA matches its receipt and upstream commit; native source wrapper/build inputs match the preceding worktree. No interpreter implementation was copied into the compiler.
- `focused-oracle-tests.tap`: 32 existing scalar-structure regressions passed, no skips, across native and WASM reference sessions and generated C.
- `target-boundary-tests.tap`: both selected original scalar fixtures preserve all 34 target boundaries.
- `initial-setup-tests.log`: original combined run. The independent ASan/UBSan allocation regression and target-boundary regression passed; reference tests failed because an initial setup-script typo prevented the oracle link from being created. The unchanged native/WASM tests passed after input verification/link creation in `focused-oracle-tests.tap`. The setup failure is retained, not counted as a product failure or passing qualification.
- `independent-results.json`: five accepted independent programs, ten reference executions and 32 generated-C executions. Both references and both compiler revisions/profiles agree on output. All generated-C executions use `-O1 -fsanitize=address,undefined -fno-sanitize-recover=all`, with `ASAN_OPTIONS=detect_leaks=0` and a separate live-allocation counter where relevant. These are address/UB plus ownership checks, not LeakSanitizer qualification.
- `nontrapping-identity.json`: representative successful scalar-structure calls without error trapping produce byte-identical C on baseline and candidate in both numeric profiles.

| Repeated caught failure | Main live allocations, 1 / 25 iterations | PR #68 live allocations, 1 / 25 iterations |
| --- | --- | --- |
| Original nested DATA scalar-structure source | 10 / 58 | 8 / 8 |
| Local structure-array element passed as scalar actual | 6 / 126 | 1 / 1 |
| Selected `ON ... PROC` scalar structure call | 6 / 126 | 1 / 1 |

Every row has the same observations in `native-bbcsdl` and `binary64`. The stable nonzero count includes surviving program/global/error-report state; no per-iteration growth remains in the candidate.

Additional independent successes cover alias-changing argument side effects and an inner LOCAL handler that restores the outer handler and rethrows. Original sources and every raw observation remain in the JSON records and `.bas` files.

## Preserved boundary and residual

`duplicate-structure-formals-normal-return.bas` completes identically in both references. Both compiler revisions refuse it at line 7, column 5 with `CompileError(code=syntax, message=duplicate parameter)`. This is an unchanged explicit compiler boundary, not a regression. The first independent script stopped at this refusal; `followup-boundaries.mjs` then recorded both compiler refusals and both reference results without changing the source. Its original failure log is retained.

`ordinary-scalar-argument-residual.bas` is an additional pre-existing leak outside PR #68's scalar-structure scope. It calls `PROCtake(STRING$(128,"x"),1 DIV 0)` inside a repeated LOCAL error handler, with no structure formal. Both references complete with `done` and both compiler revisions preserve that output, but baseline and candidate retain **4 / 76 live allocations after 1 / 25 iterations** in both numeric profiles. Saved ordinary formals and earlier string actuals do not select the structure-only pending path. This is a concrete future ownership continuation, not a defect introduced by #68. `followup-boundaries.json` preserves all eight before/after allocation executions plus both reference outputs.

## Commands

Run in `/workspace/scratch/a38c0ef607c8/scalar-review` after the verified oracle link is available:

```sh
node --test --test-name-pattern='scalar structure|nested LOCAL handlers preserve pending|nested structure-array handlers preserve pending|recursive scalar structure|numbered scalar structure' tests/compiler-struct.test.mjs tests/compiler-struct-wasm.test.mjs
node --test --test-name-pattern='scalar structure argument cleanup retains' tests/compiler-struct-core.test.mjs
node --test --test-name-pattern='structure queries and staged' tests/compiler-struct-core.test.mjs
node ../scalar-review-evidence/independent-review.mjs
node ../scalar-review-evidence/followup-boundaries.mjs
```

The independent scripts import both detached source revisions from neighboring worktrees. `independent-review.mjs` intentionally preserves its first raw run, which ends at the existing duplicate-formal refusal; the follow-up script completes that boundary record. Scratch generated C and native binaries are reproducible and need not be committed. Preserve this report, JSON records, `.mjs` review scripts, `.bas` sources, and the three test/review logs. No production source, branch ref or PR metadata was changed during this review.
