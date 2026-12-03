# Bounded review of the #70 Linux x64 SDL failure

This review preserved the original failure and inspected only the bundle,
launcher, build/test configuration and historical receipts. It did not inspect
the interpreter parser/evaluator implementation, alter production or test code,
change limits, retry remote jobs or mutate any remote PR/ref.

## Observed failure

[Job 144066990594](https://github.com/CrispStrobe/crispbasic/actions/runs/47052302485/job/144066990594)
executed #70 test merge `520efb87382b5a491c1fd7aabb539c4152839666` and failed
`full SDL source/bundle bytes: ON ERROR trap keeps batch lifetime` at
`tests/bundle-sdl.test.mjs:71`. Its complete log is retained unchanged apart
from an added final newline in `144066990594.log`.

The original unnumbered source bytes are retained in `original-source.bas`:

```basic
ON ERROR PRINT "CAUGHT=";ERR:END
ERROR 123,"expected"
```

The direct SDL process exited 0. The embedded application exited 1 with empty
stdout and stderr. The failed assertion occurs before byte equality and the
expected-output assertion, so this log does not independently establish the
direct process's stdout. The subtest elapsed about 204 ms; the suite reported
17 passes and one failure. No timeout or parent-process signal was reported.

## Source comparison and what it establishes

`source-identities.json` records Git blob IDs, SHA-256 digests and byte counts
for 13 relevant inputs at #68 `66702a9` and #70 `47be323`: the full SDL launcher,
upstream patch/lock and source loader, native builder/target definitions,
bundle/source/path modules, the two selected test modules and SDL workflow.
All 13 are byte-identical. The `build:sdl:native` and
`test:bundle:sdl-native` npm commands are also identical. The successful #68
Linux x64 SDL log, `144049344348.log`, is retained for comparison.

The inspected `sdl/launcher.c` returns 125 with a diagnostic on its own
validation/extraction/launch failure path. Its child returns 126 with `perror`
if `execv` fails. After a successful fork/exec, the parent returns the child's
ordinary exit code, or 128 plus its terminating signal. **Under that source,
the observed empty-output exit 1 is consistent with the SDL child runtime
exiting ordinarily.** The log does not expose the child-runtime cause.

Source identity is not proof of byte-identical hosted runtime binaries or
host system libraries. Neither candidate's runtime artifact was independently
downloaded during this review. A passing #68 run and failing #70 run on these
unchanged inputs do not, on their own, establish an environmental cause or a
specific intermittent defect.

## Historical comparison

The preserved #49 log `pr49-linux-x64-original-failure.log` comes from job
`143123012078` in immutable evidence commit
`b578fdc2513b0a5959622d7169cbc6c41c53b256`. It failed a **different program**,
`interactive-state APIs and VDU bytes`, in the **direct** SDL process: exit 1
instead of 0. At that revision the diagnostic retained stderr only, so empty
stdout cannot be inferred. Its `ON ERROR` test passed.

`pr49-diagnostic-followup.json` preserves the subsequent diagnostics-only
change that added both output streams. `pr49-followup-README.md` records that
the next Linux x64 run succeeded while an ARMv7 hold/cancellation test failed
with an early exit. Those historical observations support retaining an
undetermined SDL failure as a live concern; they do not prove a shared cause.

## Local replay availability

No reusable SDL runtime pack or `bbcsdl` binary was found under `/workspace`
or `/tmp`, including hidden files and followed symlinks. `xvfb-run`, `Xvfb`,
`sdl2-config` and NASM are absent. `local-availability.json` records the checks.
**No local SDL execution is claimed.** No substitute runtime was downloaded
or built, and the fixture, assertions and 60-second timeout were unchanged.

The bounded diagnosis therefore ends with the original failure preserved,
the launcher-level failure class narrowed, and the child-runtime cause still
unknown. The next complete candidate gate must execute the unchanged SDL
path successfully; a future success must retain this failed attempt rather
than relabel it as passing or diagnosed.

## Latest remote observation — 07:22:38 UTC

`status-072238.json` preserves the refreshed connector snapshots. Together
with the already completed selected jobs in the intake receipt, #68 has
23/26 selected successes, one running job and two queued jobs. #70 has eight
successes, the same failure, one running job, seven queued jobs and nine
dependent jobs not yet created. These are scheduling/status observations,
not fresh complete integration preflights or checkout proofs for new successes.

Open PRs were still #68, #69 and #70. The branch inventory had 152 heads with
no deletions. The concurrent documentation branch
`docs/shared-em-64bit-roadmap-20261203` had advanced to
`868cf595c1fca43f004afd8842e2d2f6ed222fd7`; the two newly observed ordinary
scalar cleanup branches belong to the parent task. Raw heads are retained in
`branch-heads-followup.tsv`.
