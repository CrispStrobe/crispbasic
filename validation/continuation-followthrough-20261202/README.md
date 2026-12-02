# Continued-expression qualification follow-through — 2026-12-02

## Candidate and scope

The saved candidate is [PR #65](https://github.com/CrispStrobe/crispbasic/pull/65)
at `1f1702e0e491c56c9242714aa8c4b0e880895dbc`, exact tree
`7bc3549188f83706fc3c9f66cc8a7cfe48356cdc`, against actual main
`7d7134cddf2035773da888157ab07e2a674c33be`.

This continuation repairs four incorrect ARMv7 fixture expectations and binds
automatic integration to immutable executed checkout identities. It preserves
the complete original #65 error-location implementation and all contributing
histories. It changes seven files: three test files, the merge policy and its
tests/documentation, and `PLAN.md`. Compiler, ordinary/debug runtimes, source
preparation, interpreter patches and lockfiles remain unchanged from `bec83d6`.

Five incremental remote checkpoints are recorded in [publication.json](publication.json).
Each remote tree was verified against its exact local tree before advancing a
branch. The final candidate was fetched again and compared byte-for-byte with
the qualified local snapshot. All ref updates were fast-forwards with expected
heads; no existing source history was replaced.

## Intake reconciliation

During intake #63 merged as `3fb9f583dd0a52ffe9f0ea53e405934f3d78f348`, following
its complete 26-job qualification. #64 then auto-merged as `7d7134cddf2035773da888157ab07e2a674c33be`.
Its actual merge tree equals the tested #64 source tree
`0ab6e786c44249daae665c6c61de29dda53ea1fd`; this equality does not turn its old
stacked-base jobs into fresh current-main execution.

GitHub removed ten merged source branches. They were restored at their original
heads without moving surviving refs. [remote-intake.json](remote-intake.json)
contains the observed branch inventory and individual restoration receipts.
The #64 hold was added after the automatic merge had already completed; #65's
hold was applied while it was open and remains its integration veto.

## ARMv7 failure and correction

The original [ARM CPU run 46964152381](https://github.com/CrispStrobe/crispbasic/actions/runs/46964152381)
reported 1,050 passes, four failures and zero skips. Each failure occurred while
checking the native interpreter against a newly added fixed output anchor,
before the compiled comparison. The full [original job log](armv7-original-failure.log)
is retained. All four programs completed with empty output on the native
ARMv7 reference.

This behavior is already implemented and independently anchored in
`tests/compiler-numeric-errors.mjs`: native ARMv7 real-to-`%` assignment maps
positive `1E100` to `-1`, while x64, AArch64 and explicit binary64 raise error 20.
The new ON ERROR tests had omitted that existing target distinction.

| Original source-cursor case | Native ARMv7 output | Other qualified profiles |
| --- | --- | --- |
| Assignment after continuation | Empty, successful completion | `20:70:Number too big` |
| Numeric DATA assignment | Empty, successful completion | `20:200:Number too big` |
| First array initializer value | Empty, successful completion | `20:20:Number too big` |
| Later array initializer value | Empty, successful completion | `20:70:Number too big` |

The repair keeps every original source and default output unchanged and adds
an explicit `nativeArmv7Output`. The existing test-target identity selects that
expectation; host `process.arch` does not select a guest's semantics. Every
case still executes the live interpreter and compares independently generated
C byte-for-byte. Four additional companions print the actual stored values:
`-1`, `-1`, `-1,2` and `1,-1`. No test is skipped and no timeout is widened.

[Preservation checks](preservation-and-log-replay.json) prove all 37 earlier
source-cursor sources/default anchors are unchanged and identify the four new
companions. [Independent probe results](independent-probes/arm-assignment-results.json)
record 24 compiled diagnostic executions of the original cases and separate
sentinel companions. Its ARMv7 macro route runs on x64 and is explicitly a
profile diagnostic, not guest CPU qualification. Real repaired ARMv7 execution
remains required in the fresh hosted gate.

The original SDL run's macOS ARM64 job was cancelled without a runner or any
executed steps. This is separate from the four actual ARMv7 test failures.

## Immutable execution identity for automatic integration

The live Actions API changed #64's `run.pull_requests[].base` after retargeting
to main. Its [source-job log](debugger-stale-checkout.log) nevertheless shows
the old executed merge `79297af116252e7a7ffd3606ed0925b9cb2379ac`, whose base was
stacked #63 head `5fa18dc08e538102ebafa10df3843505fd25343f`. The prior policy
trusted the mutable association and could accept those jobs for the new base.

The correction requires each selected successful job to report the exact
current synthetic merge SHA in its initial pinned `actions/checkout` log.
Repository, fetched PR merge ref, checkout command and final full SHA must
agree. Existing checks independently verify the same merge's ordered main/head
parents. A later run command or SDK checkout cannot supply the evidence.
Unavailable, expired, malformed, contradictory or oversized logs fail closed.

All 99 workflow-policy tests pass, including the actual stale-association
scenario, one stale job mixed with new jobs, failed-only retries with stale
successful siblings, current complete replacement, unavailable logs, and
Linux/macOS/Windows checkout forms. The parser was also reviewed against five
actual hosted logs. This report retains two of those full logs and their
independent replay identities; the other three were read-only review inputs.

An independent reviewer found no blocking defect, reran the 69 auto-merge
tests and verified that all selected workflows begin with the expected pinned
checkout. Existing labels, review vetoes, external check/status requirements,
two complete metadata preflights and the final eligibility/base check remain.
Only immutable completed-job checkout identities are cached within an invocation.
GitHub's head-only REST merge lease still cannot atomically lease the base.

## Local qualification

| Gate | Result | Receipt |
| --- | --- | --- |
| Source suite | 402 passed, zero skips | [source.log](source.log) |
| Complete error suite | 180 passed, zero skips | [error-parity-complete.log](error-parity-complete.log) |
| Workflow policy | 99 passed, zero skips | [workflow-policy.log](workflow-policy.log) |
| Native compiler parity | 1,061 passed, zero skips | [native-parity.log](native-parity.log) |
| WASM compiler parity | 952 passed, zero skips | [wasm-parity.log](wasm-parity.log) |
| Full compiler suite | 599 passed, 35 explicit tool/platform skips, one host sanitizer failure | [compiler.log](compiler.log) |
| Repository execution corpus | 97 programs, 170 compiled executions, 154 exact comparisons, zero unexpected failures | [corpus-correct.json](corpus-correct.json) |
| Exact consumer export | 877 files; 402 exported source tests passed | [vendor-export.log](vendor-export.log) |
| Release source inventory | 899 entries; clean tree; no errors | [release-inventory.log](release-inventory.log) |

Counts overlap. Native/WASM/compiler runs used the final test/compiler source
tree; subsequently added policy/Markdown files do not change those inputs.
The composed policy suite and the final export/inventory checks ran after
composition. No claim is made that skipped toolchain routes executed locally.

The one full compiler failure is the unchanged debugger ASan/UBSan test:
LeakSanitizer reports that it cannot operate under this host's ptrace
environment. Original assertions and full-strength sanitizer requirements
remain intact. Earlier #64/#65 evidence already reproduces this failure on the
unchanged baseline and a minimal C allocation program; this continuation does
not suppress it or count it as a pass.

An initial corpus command mistakenly supplied unsupported `--json` and exited
before running. Its output/error are preserved as `corpus-invalid-invocation.*`.
The corrected documented `--output` invocation completed successfully; only
that result is counted above.

[source-identities.json](source-identities.json) records unchanged input hashes,
candidate/tree identities and reused pinned reference artifact hashes. Native
and WASM build provenance is retained in [reference-builds](reference-builds).

## Hosted gate and next continuation

[hosted-candidate.json](hosted-candidate.json) records the first fresh candidate
intake: current synthetic merge `bf803e876133d7b11eaa98be2b10c0d33418086b`,
correct ordered main/head parents, and the same final source tree. At that
snapshot no job had executed steps: 17 selected jobs were queued and nine
dependent jobs had not yet been created. This metadata establishes a requested
qualification, not execution evidence. The selected runs are:

- [CI 46975889238](https://github.com/CrispStrobe/crispbasic/actions/runs/46975889238)
- [ARM CPU 46975889127](https://github.com/CrispStrobe/crispbasic/actions/runs/46975889127)
- [SDL 46975889119](https://github.com/CrispStrobe/crispbasic/actions/runs/46975889119)
- [Windows WASM 46975889267](https://github.com/CrispStrobe/crispbasic/actions/runs/46975889267)

The [21:40:18 UTC recheck](hosted-latest.json) records two selected jobs in
progress, 15 queued and nine awaiting dependent job creation. None had yet
completed successfully. Actual ARMv7 execution was still queued.

Keep #65 held until all selected current-head/current-main jobs succeed and
their executed checkout identities are verified. Preserve any subsequent
failure before repairing it; runner cancellation is not a successful test.
The new policy is only active for automatic integration after it reaches main.
This continuation makes no release or downstream repin.

The five deferred error-identity classes remain separate. The additional
[44-probe audit](independent-probes/results.json) records 176 native/WASM and
generated-profile executions, including all nine original failing probes.
Its [review](independent-probes/README.md) explains why a blanket DATA/array
error remap would be wrong: never-defined array reads, writes and LOCAL null
arrays have distinct behavior. It also retains additional DIM/DATA mismatches
and an unstable string-array observation in both interpreters. These results
are leads for the next scoped fix, not passing parity claims.

Probe scripts are preserved exactly as executed, including their original
workspace paths. To rerun them elsewhere, redirect their explicit repository
imports to a checkout of the recorded candidate with the pinned native/WASM
artifacts available; generated diagnostic C and executables are reproducible
from the included sources and are not committed here.
