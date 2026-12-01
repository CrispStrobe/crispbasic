# Desktop and compiled graphics closure — 1 December 2026

This archival branch preserves the final local composition of desktop PR #31
and graphics PR #32 after compiler PRs #30, #34 and #35 merged. It is not an
implementation PR and must not be merged as a replacement for their reviewed
branches.

**Final hosted update:** all eight desktop SDL jobs have succeeded, including
macOS ARM64. The final [four-platform native proof](https://github.com/CrispStrobe/crispbasic/blob/ee0c5aa84f949f770ba1371a9b6ef8d1182ebfcf/validation/desktop-native-20261201/README.md)
and `final-status.json` preserve that completion and the separate hosted jobs
still pending. No source or test result was changed by this status update.

## Exact source identities

| Component | Commit |
| --- | --- |
| Main compiler base | `3eafeb8e20dd346d809bd4577cd35b5f0558a540` |
| Desktop #31 | `5fb8ea98b6b8a21ecbe4375e7f61ae5c7c19a489` |
| Graphics #32 | `b8458b77f98d3f033d7e4c0129416323c2a45b36` |
| Saved composition | `ef7b1876ad2f3523358e4824fc695c10848977e4` |
| Verified composition tree | `73d93e6d89edc704d7c4c81de2934dd73511403d` |

The saved composition has both implementation heads as parents. Its complete
Git tree equals the final local tested tree. Compiler production files are
unchanged from the current main base; this continuation adds executed
integration checks and repairs qualification infrastructure, not another
compiler implementation.

## Local results

| Gate | Result |
| --- | --- |
| Final source/package suite | 380 passed; zero skips or failures |
| Final workflow contracts | 28 passed; zero skips or failures |
| Compiler suite | 372 passed; 29 explicit toolchain/platform skips; zero failures |
| Native compiler differential parity | 762 passed; zero skips or failures |
| WASM-reference compiler differential parity | 715 passed; zero skips or failures |
| Compiler graphics core and actual generated-WASM execution | 23 passed; zero skips or failures |
| Repository corpus | 97 programs; 340 emissions; 154 exact comparisons; zero failures |

Counts overlap and must not be added. The graphics suite comprises seven
compiler-core cases and sixteen generated-application cases. Both WASM targets
execute through Node's independent WASI implementation and the public direct
and asynchronous worker hosts. Fixed request traces, byte output and output
prefixes check signed values, packed character bytes, the screen/keyboard NUL
distinction, empty and binary WIDTH input, provider mutation isolation, the
65,536-byte limit, and failed conversions before later effects.

The compiler, differential and corpus suites ran at the recorded local
baseline `1bfda5d5ce7fa75993e582b1c8f8600609a50f15`. Final source/package and
workflow suites were rerun after the graphics receipt-cleanup changes. The
complete baseline-to-final changed-path list is saved in `results.json`.
All production source under `src/`, interpreter inputs under `native/` and
`wasm/`, public BASIC examples, compiler tests, lockfiles, package files and
the corpus auditor are identical between that baseline and the final
composition. No earlier result is silently relabeled as a new execution.

The generated-WASM graphics run was made at local commit
`6bb6428` before desktop composition; its compiler, host, toolchain adapter and
test inputs were independently checked unchanged in the final tree. Emscripten
3.1.64 compiled the actual modules. Native and WASM reference binary hashes
match their retained receipts and the pinned upstream revision; all ten locked
local WASM build inputs matched before reference reuse.

The corpus additionally records 48 reviewed refusals, 156 interpreter runs,
170 compiled runs and 38 unavailable native pin references. These values
preserve the existing qualification limits; they are not physical-board
execution evidence.

## What this continuation repaired

The graphics branch now contains the already-merged source emitter alongside
the operation-revision-2 host. It compiles the existing 44-query SDL source for
both WASM targets, requires full output equality with the separately executed
SDL interpreter, and records the source/C/WASM identities and operation trace.
The three-engine workflow requires both compiled and host-only query receipts.

The previous graphics runtime workflow failed after successful browser tests
because multiline `.build` artifact paths omitted `include-hidden-files`.
Browser, portable-host and direct-target receipt uploads now retain those
files while still failing on missing artifacts.

SDL case teardown is included in each recorded test outcome. Browser/server
cleanup errors produce failed receipts, remaining cleanup still runs, aborted
cases cannot pass, and a previous receipt is invalidated before startup.
Subprocess regressions inject context-close failure, browser-close failure and
abort; each exits 1 and replaces stale green JSON with `passed: false`.

## Hosted evidence and remaining gates

The separately archived [native desktop proof](https://github.com/CrispStrobe/crispbasic/blob/ee0c5aa84f949f770ba1371a9b6ef8d1182ebfcf/validation/desktop-native-20261201/README.md)
verifies actual Windows ARM64/x64 and macOS ARM64/x64 execution. Each host
passed ten direct scenarios and twenty relocated executions. Archive digests,
all 94 source fingerprints, runtime payloads, launchers and exact execution
outputs were independently checked against tested merge `6a7bfce2`.
That snapshot includes #30/#35, but not the subsequent #34/#32 composition.
macOS ARM64 was queued in the initial snapshot and subsequently passed,
completing all eight jobs of desktop workflow `46704214084`. The nine dependent
native-compiler/portable jobs in runtime workflow `46704214387` remain queued.

The earlier graphics head `fe784341` passed 14 complete SDL interaction groups
in each of Chromium 151, Firefox 153 and WebKit 26.5, including 44 host text
queries per target. The downloaded archive and every source fingerprint were
verified. These are earlier host-only text-query results, not execution of the
new compiled text-query fixture. See the [graphics qualification record](../graphics-text-queries-20261201/README.md)
for the exact receipts and four additional fixed-reply replays of the compiled
source through direct/worker hosts.

Fresh hosted qualification on `b8458b77` is still required. This local record
does not establish final-head SDL screen/font parity on all three engines,
macOS ARM64 execution of this combined final tree, Developer ID signing or
Apple notarization. No signing
credentials or Apple submission were used. GitHub auto-merge is disabled in
the repository; no pending implementation was merged by this continuation.

## Saved evidence

- `results.json`: exact source identities, commands, results, source-equivalence
  checks, reference hashes and qualification limits.
- `source-inputs.json`: 298 source/test/toolchain input paths with byte sizes,
  SHA-256 values and Git blob identities.
- `local-evidence.tar.gz`: thirteen original logs/receipts, including the full
  corpus audit and the final source/workflow reruns. Its byte size and SHA-256
  are recorded in `results.json`.

The older qualification branch and its archived results remain unchanged.
Current consumer reconciliation is documented separately in CrispBASIC #38
and Brickwright #2058; private corpus source and generated derivatives remain
in their owning private repository.
