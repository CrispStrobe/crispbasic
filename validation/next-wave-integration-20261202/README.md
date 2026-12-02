# Next-wave reconciliation and qualification — 2026-12-02

This evidence branch preserves the work behind
[integration PR #60](https://github.com/CrispStrobe/crispbasic/pull/60).
It is a receipt branch, not an implementation branch to merge.

## Interim checkpoint

The reviewed base is `7039cfc71244b340274905fa7d93f06b7da0b8d7`. The integration
preserves the original #52 launcher, #56 roadmap, #57 binary-record, #58
debugger and #59 compatibility histories. The publication record inside the
archive maps local commits to the GitHub-created commits and verifies identical
Git trees; source branch history is preserved without force updates.

The initial #52/#56/#57 composition was saved as
`1cb3a9e60a7fbc1f7903dd94a8c9e558255352b6`. Its source suite passed 382 tests,
compiler suite passed 501 with 35 explicit toolchain/platform skips, and
workflow contracts passed 90 with no skips. The static repository corpus had
zero unexpected failures. These are initial-candidate results, not final
combined qualification. Counts from overlapping suites must not be added.

## Independent review and corrected failures

The original debugger proposal could leave running execution alive after
termination, surface an unhandled pipe error during disposal, retain an
abandoned call depth after error unwinding, round a large integer snapshot,
and lose buffered native file bytes on cooperative termination. Peer review
also reproduced an owned descendant surviving normal leader exit and embedded
carriage returns being removed from malformed commands. The preserved original
probes, corrected tests and independent review identify each failure and repair.

The initial compatibility proposal reported error 255 rather than BBC error 6
for a trapped string condition and leaked its owned condition string. The
native/WASM comparisons and independent allocation-count probe preserve the
before-fix evidence and corrected behavior. Controlled-clock qualification
compares the real pinned native calendar/formatting behavior and generated C
at 25 fixed clock/timezone anchors across three numeric profiles.

The debugger peer review compared 30 corpus programs across three C99 numeric
profiles (90 comparisons) and checked all 34 target boundaries. Disabled
debugging did not alter generated C. The original sanitizer gate remains
enabled: the local full-strength run has 13 passes and one failure because
LeakSanitizer cannot scan the ptraced execution host, before any debugger
session starts. The separately labeled local diagnostic passes all 14 tests
with address/undefined-behavior checks active and leak detection disabled.
That diagnostic is not leak qualification and does not replace hosted checks.

## Oracle provenance

The native oracle was built from unmodified locked inputs at BBCSDL
`6c302988ee2a08c5f9a65fa3eb8e76bcacc6079f`, using GCC 14.2 and a user-local
NASM 2.16.03. Its SHA-256 is
`26ec570b691ec6882d0983bf0c01d91ee908acba7fcd3287766716952a14e2bb`; the
native runtime suite passed 32/32. The 14-input equivalence receipt shows that
the qualified suppliers and reviewed proposals retain the same interpreter
build inputs and locks.

The WASM oracle is official Actions artifact `15563434358`, from qualified
run `46792305522`. The downloaded archive is 123,171 bytes with SHA-256
`55eb09ab619e14ddddc27464731087401a4be64dbf1d5e72cfe29c55ad6f1f8f` and valid
ZIP CRCs. The module/binary hashes, all ten local inputs, all six locked
upstream inputs, Emscripten 3.1.64 lock and license notices were verified
against the current checkout. The archive's build receipt is preserved;
signed download URLs and credentials are not included.

## Replay and limits

Run `python3 verify.py` from this directory. It verifies the complete member
set, sizes and SHA-256 digests of each receipt archive without extracting or
executing any archived program. Original failures are retained beside the
successful follow-through. The archive contains logs and small reproduction
sources, not shipped toolchains or interpreter binaries.

This interim checkpoint does not establish a final current-head/current-base
hosted gate, a merge, release publication, downstream supplier adoption or
physical-board execution. Later receipt sets must identify their exact
candidate, base and scope separately.
