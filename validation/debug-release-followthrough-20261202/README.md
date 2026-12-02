# Debugger, release inventory and trapped-error follow-through

This evidence branch preserves receipts; it is not an implementation branch to merge.
The implementation is [PR #63](https://github.com/CrispStrobe/crispbasic/pull/63).

## Candidate and integration status

- Candidate: `47c25d2afe2d8401ad031bc82deef652323aff51`
- Exact source tree: `405dddc63e7c40c7403a7b9a112e3d3a2ccba92c`
- Current main/base: `7039cfc71244b340274905fa7d93f06b7da0b8d7`
- Verified test merge: `3a3b682a2fadffc5e9fba2a7227b472598a5af59`, with exactly
  those base/head parents and the same tree.

All eight source heads (#52 and #56–#62) remain ancestors. Source branches remain
intact and component PRs carry `hold`. #63 is ready with `ci:compiler`; its
trusted policy requires all **26 actual successful hosted jobs** for the exact
candidate and current main. Local checks, skipped placeholders and earlier-head
successes do not satisfy that platform gate. This is not yet a qualified
supplier, release or downstream repin.

The initial hosted snapshot at 16:09:51 UTC records three baseline jobs queued,
six expanded jobs skipped, and seventeen expanded matrix jobs absent behind
skipped placeholders: zero required successes. After verifying the PR was
ready with the exact identities, `ci:compiler` was removed and re-added once at
16:11:02 UTC to request a fresh ready-state label event. No code, workflow,
assertion or execution limit changed. The initial skipped attempts are retained;
see `ci-ready-label-reschedule.json`. A later hosted snapshot will record the
observed scheduling outcome.

## What the composed changes repair

The existing next-wave #60 preserves #52 and #56–#59. This follow-through adds
#61's debugger CLI and #62's source-package verifier with their review fixes:

- Debugger CLI: propagate runtime status; validate scripted commands; end idle
  input waits when a session ends; bound serialized stops/snapshots/watches;
  clean up on signals, compilation interruption and output-pipe closure.
  Successful empty programs remain successful. An independent live-process
  check confirmed closed-pipe exit 141, process reaping and temporary cleanup.
- Release verifier: inspect actual npm inventory with lifecycle scripts disabled;
  require advertised entry points and nonempty legal/user documents; reject
  invalid release versions/headings, unsafe files and Node-invalid exports.
  Adverse export fixtures are checked with actual Node package resolution.
  This is source-package inventory validation, not release artifact qualification.
- MinGW x64: eight real access violations in the preceding #60 Windows run
  motivate a narrowly guarded supported non-SEH setjmp mode, before all headers.
  The existing failing fixtures remain, and both numeric profiles execute at
  O0/O1/O2 in the actual Windows compiler gate. The upstream saved-frame
  regression is a diagnostic lead; actual Windows execution remains necessary.
- Error scopes: native and WASM oracles proved that the old compiler restored
  abandoned LOCAL/parameter bindings incorrectly. Errors now retain their current
  values while releasing discarded saved ownership. Normal return restoration
  and PRIVATE active-site behavior remain distinct. The exact original nested
  LOCAL string/array program prints 128 x characters followed by `:16` in both
  references and both corrected compiled profiles.
- Handler restoration: independent review found a local checkpoint could be
  revived after its saves were discarded by a global handler. `RESTORE ERROR`
  now verifies the current handler is local before changing the chain, preserving
  native fatal 512 versus binary64 catchable 255. The exact prior failing program
  remains in differential and sanitizer regressions.

The isolated MinGW ABI adjustment retained byte-identical nontrapping and
non-native generated C. That claim does not apply to the separately corrected
shared C99 error-scope runtime. The compiler remains original BSD code; no
external parser or evaluator source was copied.

## Complete local checks on the frozen candidate

The complete commands, source identities, timings and logs are retained. The
full compiler and native/WASM parity lists came directly from package.json;
only `--test-concurrency=2` was added to those three commands for this host.

| Gate | Result |
| --- | --- |
| Ordinary source suite | 400 passed; zero failures/skips |
| Workflow and trusted policy contracts | 91 passed; zero failures/skips |
| Exact consumer export | 875 files; all blobs/modes verified; 400 source tests passed |
| Native compiled C versus native BBCSDL | 958 passed; zero failures/skips |
| Binary64 compiled C versus WASM BBCSDL | 849 passed; zero failures/skips |
| Full compiler suite | 570 passed; 35 explicit platform/toolchain skips; one host sanitizer failure |
| Repository execution corpus | 97 programs; 170 compiled executions; 154 exact comparisons; zero failures |
| External-corpus audit tests with real references | 15 passed; zero failures/skips |
| Source-package inventory | Passed; 897 entries; lifecycle scripts disabled; clean checkout before/after |

The sole full-compiler failure is the existing debugger ASan/UBSan test. Its
initial direct execution reported `LeakSanitizer does not work under ptrace`
before interactive session startup. This failure is retained, not counted as a
pass or converted to a skip. The inherited ASAN_OPTIONS, LSAN_OPTIONS and
UBSAN_OPTIONS were unset. No committed setting, assertion or gate was weakened.
Actual hosted sanitizer execution remains required. The full receipt includes
all 35 declared skip reasons and verifies unchanged start/end head and tree.

The final scoped correction independently passed 118 focused checks: complete
ON ERROR/RESTORE native+WASM comparisons, core ownership/sanitizer checks and
both numeric profiles at O0/O1/O2. Earlier focused binding and file/clock checks
passed 220 and 73 tests respectively. Final CLI/release focused checks passed
29/29. These focused results are preserved alongside the broader final run.

The new repeated-allocation regression counts live ownership after 1 versus
25 iterations. Its ASan/UBSan invocation uses detect_leaks=0, as does the older
LOCAL ownership test. It is not LeakSanitizer qualification and does not replace
the separate full-strength debugger gate.

Native runtime 87/87, WASM runtime 225/225 and fixed interpreter parity 11/11
also passed on the earlier composed checkout. These receipts identify that
head explicitly. All recorded interpreter build inputs and the trusted merge
policy remain identical at the frozen head. Final binary/module hashes still
match their build receipts; the corpus and full compiler comparisons actually
execute both references on the final candidate.

## Explicit existing compatibility follow-ups

Two independent reductions prove separate preexisting discrepancies, documented
in PLAN and the compiler contract:

1. Repeated structure DIM: both interpreters preserve PRIVATE structure contents
   across another DIM; the compiler reinitializes them. The program reproduces
   without any error handler. The scope fixture dimensions once to isolate its
   ownership behavior. See `private-struct-repeat-dim.json`.
2. Duplicate nonempty PRIVATE strings: both interpreters can raise error 31
   before entering the body; pre-correction and current compiled profiles enter
   it. Empty/undefined caller strings remain accepted, and reverse partial
   bindings are observable, so an unconditional duplicate-name guard would be
   incorrect. `duplicate-private-baseline.json` preserves all six routes without
   any ON ERROR. The original caught-error observation remains in the independent
   adversarial record; it was not silently removed.

Generated heap ownership does not qualify reads of abandoned BBCSDL LOCAL stack
allocations. Differential tests observe valid scalar state, heap-backed formal
references, or LOCAL allocations retained before the handler checkpoint.

## Evidence map and provenance

- `final-local-results.json`: exact candidate/base identities, counts, corpus
  totals and final executable/module hashes.
- `*-receipt.json`, native/wasm parity JSON, and compressed final logs: actual
  commands, timings, source identities and every outcome.
- `repository-corpus-final.json.gz`: complete source census and execution records.
- `final-ancestry-inputs.json`: all eight preserved source heads, unchanged
  interpreter inputs and merge-policy blob/hash checks.
- `integration-registration-review.json`: independent review of ancestry,
  registration, scope documentation and the exact 26 required hosted job names.
- `pr63-hosted-initial.json.gz`: raw current-head/base run/check/review metadata,
  including initial skipped selection and queued baseline jobs.
- `initial-README.md`, `snapshot.json`, Windows/SDL logs: historical #60 evidence,
  including all eight Windows access violations and earlier browser failure.
- Scope/ownership/RESTORE before/after records retain independent references and
  the reviewer-discovered defects, including attempts that did not pass.
- `native-build.json`, `wasm-build.json`, `reference-provenance.json`: pinned
  upstream and tool/source hashes. The native oracle was built from its lock;
  the hosted WASM artifact ZIP, modules and every local source input were verified.
- `publication-map.json`: local repair/checkpoint IDs mapped to remote commits;
  Git-data publication preserved exact trees and mapped parents. Original source
  proposal IDs remain intact.

Historical evidence is explicitly labeled by its source checkpoint. In
particular, the earlier generated-only LOCAL anchor was corrected only after
both independent interpreters established its bytes; the BASIC source itself
is unchanged. Later guard tests retain the initial stale-checkpoint failure.

SHA256SUMS covers every evidence file other than itself. No credential, generated
binary, downloaded toolchain or interpreter source checkout is committed here.
