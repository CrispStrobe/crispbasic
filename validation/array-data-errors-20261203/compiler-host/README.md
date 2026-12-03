# Independent local compiler-suite classification

Reviewed on 2026-12-03. Exact candidate: `d8b3d04fb40d4ac763aed95e39ee4ed907f29c55`. Baseline: `327213a483cbf32cc7450bca300b26ceae20a1de`.

## Result

The original full `test:compiler` run exited 1: **1,310 tests, 1,274 passed, 1 failed, 35 skipped**, with zero cancelled and zero todo. Its duration was 186411.055846 ms. This is a failed local suite, not a full pass. The original complete output remains in `../full-compiler.log`; its SHA-256 and exact counts are recorded in `summary.json`.

The sole failed test is `compiled debug session supports breakpoints, step, next, stepOut, inspect, and clean exit under ASan/UBSan`, declared at `tests/compiler-debug-session.test.mjs:48`. Its first direct execution of the sanitizer-instrumented program fails at line 76, **before the test creates its interactive debugger session**. The preserved process diagnostic is:

```text
LeakSanitizer has encountered a fatal error.
HINT: For debugging, try setting environment variable LSAN_OPTIONS=verbosity=1:log_threads=1
HINT: LeakSanitizer does not work under ptrace (strace, gdb, etc)
```

This same failure reproduces on the original baseline and exact candidate in separate detached worktrees. That establishes an existing local host/sanitizer incompatibility for this test; it provides no passing evidence for the interactive portion that the failing prerequisite prevents from running. Full-strength hosted qualification remains necessary.

## Independent reproduction and source identity

The following exact selected test command ran independently in detached worktrees at the baseline and candidate commits:

```sh
node --test --test-name-pattern '^compiled debug session supports breakpoints' tests/compiler-debug-session.test.mjs
```

| Snapshot | Exit code | Tests | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: | ---: | ---: |
| Baseline `327213a` | 1 | 1 | 0 | 1 | 0 |
| Candidate `d8b3d04` | 1 | 1 | 0 | 1 | 0 |

Both outputs identify the same line-76 execution failure and LeakSanitizer diagnostic. `baseline-original.log` and `candidate-original.log` preserve their original unsuppressed output. Neither the tests nor production sources were edited. `ASAN_OPTIONS`, `LSAN_OPTIONS`, and `UBSAN_OPTIONS` were absent. No suppression, fallback, reduced assertion, or mitigation rerun was used.

The test file, `src/compiled-debug-session.mjs`, and `src/debug-protocol.mjs` have identical Git blobs at both snapshots. The exported `debugRuntime` text is also byte-identical. Their identities, exact commits, Node version (`v24.22.3`), and GCC version (`Debian 14.2.0-19`) are preserved in `identity.json`. The broader compiler/runtime changes remain present in the candidate; the baseline reproduction independently demonstrates that these changes are not required to trigger the observed failure.

## All 35 skips accounted for

The full log contains 35 individual skipped-test records. Of these, 27 include a descriptive reason and 8 print the generic `# SKIP` label. The generic records correspond to existing boolean prerequisite checks in `tests/compiler-freestanding.test.mjs`, which is unchanged between the snapshots.

| Prerequisite or platform gate | Skipped | Evidence |
| --- | ---: | --- |
| Direct DOS 8086 execution | 1 | ACK C and an independent DOS CPU emulator required |
| AVR firmware | 4 | Binary64 AVR compiler unavailable |
| WASI and Brickwright | 5 | WASI compiler unavailable |
| ARM / RP2040 | 5 | Two build tests require `haveArm`; three execution tests require `haveArm` and `RP2040` |
| RV32 | 3 | One build test requires `haveRiscvLibc`; two execution tests also require `RiscV32Machine` |
| Legacy compiler / CPU prerequisites | 16 | AmigaCPM 3, AtariTOS 4, BK10DX 5, UnixV7 4; log names unavailable compiler/CPU prerequisites |
| Windows-only descriptor boundary | 1 | Windows-only test skipped on this Linux host |
| **Total** | **35** | All original skipped-test lines retained in `summary.json` |

The ARM/RP2040 and RV32 rows account for all eight generic labels. These are unavailable prerequisite or platform gates, not newly relaxed tests. They were classified from the preserved output and original conditions without rerunning the unavailable toolchain lanes.

## Preserved evidence

- `../full-compiler.log`: complete original full-suite output.
- `baseline-original.log`: original unsuppressed baseline replay.
- `candidate-original.log`: original unsuppressed candidate replay.
- `identity.json`: commit, source-blob, debug-runtime, and environment identities.
- `summary.json`: exact aggregate counts, all 35 raw skipped-test records, replay results, and output hashes.
