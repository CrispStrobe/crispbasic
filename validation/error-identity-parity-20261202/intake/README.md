# Independent CrispBASIC intake and #65 qualification review

## Scope and observation

Read-only review of `CrispStrobe/crispbasic` on 2026-12-02 after #65 merged at
22:33:45 UTC. Repository sources and remote refs were not modified by this
review. The GitHub connector reports no open PRs at the intake snapshot.

## Exact identities

| Object | SHA |
| --- | --- |
| Prior main / base | `7d7134cddf2035773da888157ab07e2a674c33be` |
| #65 candidate | `1f1702e0e491c56c9242714aa8c4b0e880895dbc` |
| Executed synthetic merge | `bf803e876133d7b11eaa98be2b10c0d33418086b` |
| Actual #65 merge / observed main | `c4a9d6aed5454428c9f341a3911ded52628bae3c` |
| Candidate, executed merge and actual merge tree | `7bc3549188f83706fc3c9f66cc8a7cfe48356cdc` |

Both synthetic and actual merges have the ordered parents **base, candidate**.
The actual merge identities were read using local Git object metadata in the
fresh checkout. The synthetic merge identities were independently read from
[GitHub's Git commit endpoint](https://api.github.com/repos/CrispStrobe/crispbasic/git/commits/bf803e876133d7b11eaa98be2b10c0d33418086b).
That response also reports GitHub's signature verification as valid.

## Complete selected qualification

All **26** jobs selected by `expectedJobs(new Set(['ci:compiler']))` succeeded.
The observed and expected workflow/job sets are identical: no missing jobs and
no extra successful jobs counted as substitutes.

Every complete job log was retrieved through the GitHub connector and its
initial checkout excerpt preserved in `pr65-checkout-evidence.json`. The
repository's merged `checkoutShaFromLog` parser was run against all 26 excerpts.
Every excerpt identifies this repository, fetches and checks out PR #65's merge
ref using the pinned checkout action, and reports the **same expected synthetic
merge** `bf803e876133d7b11eaa98be2b10c0d33418086b`. The saved JSON includes each
excerpt, original full-log character count, parsed SHA, and excerpt SHA-256.

This establishes fresh execution against the actual prior main, addressing the
specific stale-base evidence problem discovered during #64 intake. The current
source-only, manual-release and unselected target job results are not used as
substitutes. The two skipped CI jobs (MCU builds and release) and two skipped
unselected target workflows are outside `ci:compiler`'s selected 26-job set.

| Selected job | Job ID | Run ID | Result |
| --- | ---: | ---: | --- |
| source | 143803097259 | 46975889238 | success |
| board-targets | 143803097528 | 46975889238 | success |
| wasm | 143803097751 | 46975889238 | success |
| Native arm64 | 143803097777 | 46975889238 | success |
| Native x64 | 143803097792 | 46975889238 | success |
| imported-history | 143803098357 | 46975889238 | success |
| Portable CLI macos-15-intel | 143814176592 | 46975889238 | success |
| Native compiled C on macOS x64 | 143814176595 | 46975889238 | success |
| Native compiled C on macOS arm64 | 143814176623 | 46975889238 | success |
| Native compiled C on Windows ARM64 | 143814176628 | 46975889238 | success |
| Native compiled C on Windows x64 | 143814176650 | 46975889238 | success |
| Portable CLI windows-2025 | 143814176689 | 46975889238 | success |
| Portable CLI macos-15 | 143814176691 | 46975889238 | success |
| Portable CLI windows-11-arm | 143814176694 | 46975889238 | success |
| Portable CLI ubuntu-24.04-arm | 143814176730 | 46975889238 | success |
| linux-arm64 on cortex-a53 | 143803096080 | 46975889127 | success |
| linux-armv7 on cortex-a7 | 143803097170 | 46975889127 | success |
| Full SDL ARMv7 CPU execution | 143803096878 | 46975889119 | success |
| Full native SDL windows-x64 | 143803097271 | 46975889119 | success |
| Full SDL linux-x64 | 143803097398 | 46975889119 | success |
| Full SDL linux-arm64 | 143803097441 | 46975889119 | success |
| Full SDL single offline HTML page | 143803097479 | 46975889119 | success |
| Full native SDL macos-x64 | 143803097602 | 46975889119 | success |
| Full native SDL windows-arm64 | 143803097658 | 46975889119 | success |
| Full native SDL macos-arm64 | 143803097715 | 46975889119 | success |
| Windows x64 builds and executes WebAssembly | 143803096389 | 46975889267 | success |

Workflow runs:
[CI](https://github.com/CrispStrobe/crispbasic/actions/runs/46975889238),
[ARM CPU](https://github.com/CrispStrobe/crispbasic/actions/runs/46975889127),
[SDL](https://github.com/CrispStrobe/crispbasic/actions/runs/46975889119),
[Windows WASM](https://github.com/CrispStrobe/crispbasic/actions/runs/46975889267).

The successful native compiler steps include the repository's unchanged compiler
suite and sanitizer test registrations. This review did not independently
download the produced artifact ZIPs or rerun those hosted executables. Earlier
failed/cancelled attempts retain their historical status; only the final
current-head/base executions above are used for this conclusion.

## Branch and PR overlap

The live remote `fix/error-parity-followthrough-20261202` ref is exactly
`1f1702e0e491c56c9242714aa8c4b0e880895dbc`, the already merged #65 candidate.
It does **not** implement the five deferred error-identity mappings.
The similarly named existing checkpoint is therefore not a separate active
implementation to reconcile. The no-open-PR intake and recent source history
show no competing implementation of those mappings.

GitHub removed `fix/continuation-error-lines-20261202` during #65 integration;
its exact head remains preserved in `fix/error-parity-followthrough-20261202`.
The parent agent was informed and is handling source-ref restoration.

A local clone inherited some remote-tracking names that are absent from live
`git ls-remote --heads`. Treat the live remote inventory as authoritative;
do not infer concurrent work from stale `origin/*` names.

## Safe next scope and mandatory behavioral guards

Priority 14's five error classes are still open on observed main:

| Class | Required ERR | REPORT$ |
| --- | ---: | --- |
| Negative SQR argument | 21 | Negative root |
| Negative ordinary array bound | 10 | Bad DIM statement |
| Too many array initializer values | 16 | Syntax error |
| Invalid DIM query axis | 15 | Bad subscript |
| Never-defined array spelling in numeric DATA, e.g. SQR(-1) | 26 | No such variable |

Preserve the exact nine original full-identity probes from
`validation/continuation-followthrough-20261202/independent-probes/original-fixtures.mjs`
on evidence branch `6d058907436865b15b64f4d1c2dae4341eb963ff`, along with the
44-probe/176-execution audit. ERL-only regressions do not establish ERR/REPORT$
parity.

- **SQR:** test negativity without rejecting negative zero or reclassifying
  unrelated nonfinite numeric results as negative roots.
- **DIM bounds:** preserve per-bound conversion and left-to-right early-error
  ordering. A negative earlier bound must prevent later FN side effects.
- **Initializer capacity:** retain earlier in-capacity numeric stores and reject
  capacity before evaluating any extra expression. Earlier type/range failures
  remain earlier failures.
- **DIM axes:** retain integer conversion and low-32-bit wrapping; for example
  4294967297 is axis 1.
- **DATA array reads:** SQR(-1) is un-tokenized array spelling, not a builtin.
  A never-defined array READ returns 26, but an undefined WRITE or declared-LOCAL
  null-array READ returns 14. Do not blanket-remap `cb_array_snapshot` or all
  “array not dimensioned” failures. An unknown array must fail before index
  expressions are evaluated; known DATA arrays retain their current behavior.

Additional preexisting discrepancies remain separately recorded: string DIM
bounds/axes (255 versus 6), changed-shape re-DIM (14 versus 10), and empty/invalid
numeric DATA (255 versus 16). The reference string-array overflow program that
prints partially committed string state produces unstable garbage in **both**
references. Preserve its evidence without adding a fixed garbage-output anchor.

The clean-room compiler boundary, explicit compact refusal, multi-profile
differential checks, immutable interpreter/toolchain locks, and complete current
candidate/base hosted gate remain applicable to new changes. No release or
downstream supplier repin follows merely from #65's merge.

