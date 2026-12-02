# Debugger, release inventory and error-scope follow-through

This evidence branch preserves receipts; it is not an implementation branch to merge.
The active implementation is [PR #63](https://github.com/CrispStrobe/crispbasic/pull/63).

## Checkpoint status

The checkpoint `896df3f247f94ff4303bbf8494b86f82951b3a56`, tree
`a22be11fcb7cb8e6e38eddee7dd224a56d62b211`, preserves all eight current source
PR heads (#52 and #56–#62) and their repair histories. Main remains
`7039cfc71244b340274905fa7d93f06b7da0b8d7`. This checkpoint is still under review.
It is not a qualified supplier, release or downstream repin.

## Findings and repairs

- Debugger CLI: propagate runtime status; validate scripted commands; end idle
  input waits when a session ends; bound serialized stops/snapshots/watches;
  clean up on signals, compilation interruption and output-pipe closure.
- Release verifier: inspect actual npm inventory with lifecycle scripts disabled;
  require advertised entry points and nonempty legal/user documents; reject
  invalid release versions/headings, unsafe files and Node-invalid exports.
  This is source-package inventory validation, not release artifact qualification.
- MinGW x64: eight real access violations in the earlier #60 Windows run motivate
  the narrowly guarded supported non-SEH setjmp mode. Actual Windows execution
  remains necessary; upstream reports are a diagnostic lead, not causal proof.
- Error scopes: independent native and WASM executions found that the old compiler
  restored abandoned bindings incorrectly. The unchanged original nested LOCAL
  string/array source now retains its latest scalar value. Discarding saved
  ownership and PRIVATE control records matches the interpreter checkpoints.
- Adversarial review of the correction identified a stale local-handler checkpoint
  after global ON ERROR followed by RESTORE ERROR. A guard and regression are in
  progress. This intermediate checkpoint must not be integrated.

## Recorded checks

The current source suite passed 400/400 with no skips; all workflow contracts
passed 91/91. The independent composition review records all source ancestry and
all 26 required hosted job names. Focused final CLI/release tests passed 29/29.
Before the later stale-handler finding, the scope fix passed 68 native/WASM
comparisons, 31 optimization/profile checks, and four core checks including
ASan/UBSan and independent repeated-allocation counts. These targeted receipts
are not complete current-head/current-base qualification.

The allocation-count test deliberately measures live ownership after 1 versus
25 iterations. Its ASan/UBSan invocation uses detect_leaks=0, as does the older
LOCAL ownership test. It is not LeakSanitizer qualification and does not replace
or weaken the separate full-strength debugger sanitizer gate.

## Preserved discrepancies and boundaries

The initial-README and snapshot retain the earlier #60 hosted run, including
all failures and pending jobs as observed then. They do not describe the latest
#63 state. Earlier generated-only ownership anchors were corrected only after
both independent interpreters established the exact bytes; the original BASIC
source remains unchanged in the regression suite.

A separate preexisting repeated-DIM structure discrepancy was reduced without
any ON ERROR: both interpreters preserve PRIVATE structure contents across a
second DIM, while the compiler reinitializes them. The exact program and four
outputs are in private-struct-repeat-dim.json. The error-scope PRIVATE structure
fixture dimensions once to test scope behavior independently. This structure
construction discrepancy remains a follow-up, not a claimed repair.

## Reference provenance

native-build.json and wasm-build.json record pinned upstream and source hashes.
reference-provenance.json records native tools and the downloaded, hash-verified
hosted WASM artifact. Oracle programs and before/after results are retained.
No external parser or evaluator source was copied into the BSD compiler.

SHA256SUMS covers each evidence file other than itself. Completed hosted receipts
and a final source/test identity report will be added after candidate review.
