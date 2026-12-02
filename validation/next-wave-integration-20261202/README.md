# Next-wave reconciliation and qualification — 2026-12-02

This evidence branch preserves the work behind
[integration PR #60](https://github.com/CrispStrobe/crispbasic/pull/60).
It is a receipt branch, not an implementation branch to merge.

## Frozen candidate and requested hosted gate

Final candidate `0bf50da96f765926c06147df3f6d765baf46d4dc` has tree
`708efef4d54433656716bfbde9a5a566c70e57e8`. It changes only `PLAN.md` and
`docs/debug-protocol.md` relative to the locally tested code checkpoint below.
Git verifies test-merge `e4a7a6ab36203d11d9834c8bf959838359c18bf7` has exact
parents `7039cfc71244b340274905fa7d93f06b7da0b8d7` and the final candidate,
with the same final tree. PR #60 is ready with `ci:compiler`.

At 11:09 Europe/Berlin on 2026-12-02, all 17 materialized required jobs were
queued, with zero running, completed or failed jobs. Nine further jobs depend
on `wasm`: five portable CLI, two macOS compiler and two Windows compiler jobs.
The required 26-job family is:

| Workflow | Selected run |
| --- | --- |
| Native/WASM and compiler CI | [46857335434](https://github.com/CrispStrobe/crispbasic/actions/runs/46857335434) |
| ARM CPU emulation | [46857335442](https://github.com/CrispStrobe/crispbasic/actions/runs/46857335442) |
| SDL bundles and execution | [46857335364](https://github.com/CrispStrobe/crispbasic/actions/runs/46857335364) |
| Windows WASM | [46857335373](https://github.com/CrispStrobe/crispbasic/actions/runs/46857335373) |

`hosted-handoff-evidence.tar.xz` preserves the scoped connector snapshot,
test-merge verification, final publication mapping and remote-ref inventory.
All 103 initially observed branches remain among the final 108 refs; all five
original proposal heads are unchanged. The source worktree is clean. No
failure logs, reruns, completed hosted qualification or merge are claimed.

Independent GitHub content readback also verifies the previous README and
both published local-evidence archives byte-for-byte, including all 60 members,
archive sizes, SHA-256 digests and Git blob identities. These are durable
receipt checks; they do not substitute for hosted execution. Continue by
reviewing the current run results and any real failure logs under the unchanged
merge policy. Do not integrate the held component proposals independently.

## Complete local composition check

Published code checkpoint `c5bae93af5549c96c738e5f3840a8e498cd19aa4`
and tested local checkpoint `d2c101b5e8762bc2e0b931701944d6c26cd9f51a`
have exactly tree `d22caea26dc292fd8f758d63b9903c69479e8947`.
The independent final inventory verifies all five original PR heads as
ancestors, all earlier test registrations, new package exports, both Windows
selected lists, unchanged interpreter inputs and an unchanged merge policy.
Component PRs are held for the one combined qualification in #60.

| Local gate | Recorded result |
| --- | --- |
| Source suite | 382 passed; zero failures or skips |
| Full compiler suite | 526 passed, 35 explicit toolchain/platform skips, one local LeakSanitizer/ptrace failure before debugger startup |
| Native compiler parity | 927 passed; zero failures or skips |
| WASM compiler parity | 818 passed; zero failures or skips |
| Workflow contracts | 90 passed; zero failures or skips |
| Exact consumer export | 870 Git files/modes verified; all 382 exported source tests passed |
| Execution corpus | 97 unchanged programs, 170 compiled executions, 154 exact comparisons, zero unexpected failures |
| Final debugger address/UB diagnostic | 16 passed; leak detection explicitly disabled for this diagnostic only |

The full parity commands retain every package-listed test, assertion and
budget; only Node test-file concurrency is limited to two. The execution
corpus reports its 48 expected emission refusals and unavailable native pin
references separately. Overlapping suite totals must not be added.

The final composition also restores the caller's BASIC `ERL` after successful
function return. Before-fix portable tests reproduced `ERL=140` instead of
the caller's `60` in all three generated profiles. New native/WASM fixed
fixtures distinguish caller line 20, continued caller line 90 and callee line
200. Peer review independently reproduced all three against both oracles and
all three generated profiles. Both Windows jobs require the new portable
clock/condition artifact-execution tests and retain the file-record checks.

The composed debugger/record test passes in both numeric profiles: it confirms
that `PRINT#` remains buffered before `CLOSE#`, cooperative cancellation flushes
the unchanged 22-byte native reference anchor, and debug-stepped `INPUT#`
reads separately seeded reference bytes with exact snapshots. A bare function
condition executes its side effect exactly once through step/step-out.

`local-final-evidence.tar.xz` and its manifest preserve root suite logs, the
complete corpus receipt, failed/corrected portable tests, source fingerprints,
publication mappings and independent reviews. The full-strength sanitizer
failure is preserved, and the required committed test was not relaxed.
Successful hosted execution remains necessary before integration. A later
documentation-only checkpoint may record these results; it must retain this
code and test identity, and still pass the current-head/current-base gate.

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
