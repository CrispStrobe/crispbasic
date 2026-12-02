# Frozen PR #63 ARM64 failure review

## Exact run identity

- Candidate: `a14829f56f073ea9e76ab1f2ed212e97365e050c`.
- Associated PR #63 base: `main`, `7039cfc71244b340274905fa7d93f06b7da0b8d7`.
- Workflow: `.github/workflows/ci.yml`, run `46934486801`, attempt 1.
- **Event: `workflow_dispatch`, not `pull_request`.** The PR association in
  check/run metadata does not change this event identity. A green result here
  would not replace the repository's required current-head/current-base PR gate.
- Job: `143652242968`, `Native arm64`, `ubuntu-24.04-arm`.
- Ubuntu 24.04.5, runner image `20261122.193.1`, Node 22.23.5, npm 10.9.9.
- Actual checkout log identifies the exact candidate head above.

## Failure

Setup, source/workflow checks, the pinned native interpreter build and native
runtime tests passed. The compiler step ended with **579 passed, 1 failed,
35 explicit skips**, after 87,851 ms. The sole failure was:

`ASan/UBSan rejects invalid RESTORE ERROR before revisiting discarded LOCAL checkpoints`

This is test 406, declared in `tests/compiler-on-error-core.test.mjs:124`.
The first `native-bbcsdl` iteration builds the unchanged
`mixed-local-global-rethrow` fixture with GCC, `-O1`,
`-fsanitize=address,undefined`, and `-fno-sanitize-recover=all`. Its child runs
with the original **1000 ms** timeout and `ASAN_OPTIONS=detect_leaks=0`.
The child returned `ETIMEDOUT`; `assert.ifError(run.error)` at line 143 failed.
The complete test duration was 1366.5 ms, including compilation.

Child stdout was checked empty before that assertion. Captured child stderr
was not printed by the failed assertion, so this hosted log alone does not
establish its contents. No sanitizer diagnostic was logged. There is no load
telemetry that establishes a transient scheduling or startup explanation.

The separate debugger ASan/UBSan test 170 **passed in 532.5 ms**, including its
ordinary leak-detection configuration. Nested error unwind sanitizer test 404
and allocation-balance test 405 also passed. This failure is different from
the local ptrace/LeakSanitizer limitation.

The source, Native x64, WASM, imported-history and board-targets sibling jobs
were still queued at the initial observation. Exact latest observed statuses
are preserved in the raw jobs receipt.

## Source-level explanation and isolated reproduction

`native-bbcsdl` intentionally selects `CB_REAL_BINARY64` on ARM/ARM64 while
keeping `CB_FATAL_ERROR_CODE` at 512. The existing `cb_err_restore` incorrectly
selects its catchable error-255 path by the numeric-storage macro. For the
fixture's global handler, that catchable error re-enters `RESTORE ERROR`
repeatedly instead of exiting with the expected native fatal error 512.

The exact original fixture, timeout, sanitizer flags and assertions were used
in the independent `restore-profile-branch-probe.mjs` without changing the
repository implementation:

| Linux x64 build | Result |
| --- | --- |
| `native-bbcsdl`, ordinary native storage | Exits 1 with error 512 in 8.7 ms |
| `native-bbcsdl`, `-DCB_REAL_BINARY64=1` | Times out after about 1008 ms, no output, despite fatal macro 512 |
| Explicit `binary64` profile | Times out after about 1008 ms, no output, fatal macro 255 |

The forced macro isolates the numeric branch selected on ARM; it is **not ARM
CPU execution or an independent ARM BBCSDL oracle**. Combined with the actual
hosted ARM failure and emitted macro definitions, it identifies a source-level
semantic-profile mismatch. Increasing the timeout would not resolve the
identified recursive handler path.

## Safe follow-through

Keep the original fixture, timeout, sanitizer flags, expected native diagnostic
and expected explicit-binary64 timeout. Repair the distinction between numeric
storage and the explicitly selected error ABI in a separate minimal checkpoint,
then run the original gate unchanged. An unchanged retry can preserve an
additional observation, but should not be represented as a diagnosis or a
substitute for fixing the identified source branch.

No retries, source mutations or GitHub changes were performed by this review.
The raw decoded job log, full job/run metadata, check metadata, original test,
exact BASIC fixture and independent harness/output are preserved alongside this
report.
