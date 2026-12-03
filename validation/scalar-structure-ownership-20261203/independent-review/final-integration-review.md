# Final independent integration review — PR #68

## Conclusion and exact identity

No concrete integration blocker was found in candidate
`66702a9752eaadaca0d5d6897bb91c6982ac85bc`, tree
`85144d2f74cfdb992e5bec266637a5ae58a3f93e`.

A fresh `git ls-remote` confirmed that
`refs/heads/work/scalar-structure-ownership-20261203` names exactly this commit.
This review is read-only except for its evidence files. It does not claim that
the pending current-head hosted gate has completed and performs no merge.

This revision supersedes previously reviewed candidate
`79734e9ac1417b6d95bdb350d01211aa5eeeaa88` (tree
`b2b548b53747cd918905ce005860dee782d0e254`). An independent main advance
integrated PR #67 as `d9d2bca72dffa72494dcc6e4711b8d82bd0e1c63`, with exact
ordered parents `327213a483cbf32cc7450bca300b26ceae20a1de` and
`d8b3d04fb40d4ac763aed95e39ee4ed907f29c55` and the previously tested tree
`c170cb8072a886f93152a733885be9f0726b9fa3`. Fresh Git refs confirm that actual
main head, the new candidate head, and the restored PR #67 source branch at
`d8b3d04`. The new candidate's ordered parents are `79734e9` and `d9d2bca`.
This review does not infer a current base from stale connector metadata or
attribute the independent merge to the root continuation.

Only PLAN and CHANGELOG changed between the previous and current candidate;
all reviewed production, tests and policy are unchanged. The fresh required
hosted gate must now qualify `66702a9` against actual main `d9d2bca`; scheduling
or successes for the superseded `79734e9` cannot qualify this head/base pair.
Machine-readable verification is saved in `final-integration-identity.json`.

## Preserved histories and reviewed file identities

`git merge-base --is-ancestor` succeeds for the actual main merge and all required checkpoints:

| Preserved contribution | Exact ancestor |
| --- | --- |
| Actual main merge of PR #67 | `d9d2bca72dffa72494dcc6e4711b8d82bd0e1c63` |
| Superseded reviewed integration head | `79734e9ac1417b6d95bdb350d01211aa5eeeaa88` |
| PR #67 array/DATA continuation | `d8b3d04fb40d4ac763aed95e39ee4ed907f29c55` |
| Scalar-structure production fix | `f58c68b237264f61f5c2a299f742c6db8390cb6d` |
| Independently reviewed scalar fix and regressions | `34a7e382cf0f8634cd84166f17824e71130b6377` |
| Independently reviewed release-placeholder policy | `34ce40bb21a5ad87341563a6285ad58b577bd536` |

Exact Git diffs confirm:

- All files under `src/` and `tests/`, package metadata/lockfile, and the
  interpreter/toolchain locks and WASM build-input list are byte-identical to
  the independently reviewed scalar candidate `34a7e382`.
- `.github/scripts/auto-merge.mjs`, `.github/tests/auto-merge.test.mjs`, and
  `.github/README.md` are byte-identical to reviewed policy `34ce40bb`.
- Every file under `.github/workflows/` is unchanged from main `327213a`.
- The complete difference after `34a7e382` consists only of those three
  reviewed policy files and `PLAN.md`, `COMPILER.md`, and `CHANGELOG.md`.

There is no unreviewed production edit hidden in the composition. The original
PR #67 fixtures and original scalar-structure counterexample remain in the
reviewed test files.

## Source and execution inventories

Every explicit test/script path referenced by the final `package.json` scripts
exists in the final Git tree. The new scalar-structure fixture module is
registered through the existing native/WASM structure parity runners, the
structure ownership/ASan/UBSan suite, and the portable error-identity suite.
Both Windows compiler jobs still explicitly execute that portable suite.
The original all-target source/refusal checks remain registered. Workflow job
selection, matrix inventory and execution commands have not been weakened.

The policy retains the narrowly reviewed metadata checks and all current
required-job/checkout/review/status/preflight gates. Its proposed behavior is
not used to waive the preserved earlier policy result. PR #67's independent
merge is separately recorded; the composed candidate requires its own gate
against actual main `d9d2bca` under the currently trusted policy.

## Local evidence checked

The existing log summaries match the documentation:

| Check | Preserved result |
| --- | --- |
| Source suite | 402 passed, 0 failed, 0 skipped |
| Focused structure suite | 222 passed, 0 failed, 0 skipped |
| Native compiler parity | 1,280 passed, 0 failed, 0 skipped |
| WASM compiler parity | 1,171 passed, 0 failed, 0 skipped |
| Workflow contracts | 106 passed, 0 failed, 0 skipped |
| Complete compiler suite | 1,307 passed, 1 failed, 35 skipped |
| Repository corpus | 97 programs, 170 compiled executions, 154 exact comparisons, 0 failures |
| Tracked consumer export | 889 verified files; exported source suite 402 passed |
| Source-package inventory | Passed, clean Git, lifecycle disabled, 911 entries |

The compiler failure remains the preserved debugger LeakSanitizer/ptrace host
failure; the log explicitly contains the runtime's ptrace incompatibility
message. This review does not relabel it as a pass or as leak qualification.
Hosted full-strength sanitizer execution remains required. Counts overlap.

The export receipt identifies tree
`feea02c180fa2b8d7fb0a96f1a23c1b9b632675b`, corresponding to checkpoint
`6516f610680a58858dd8bb9016fc4011d650bdf8`; the package inventory belongs to that
same final-composition check. Only `PLAN.md` and `CHANGELOG.md` changed between
that checkpoint and current final `66702a9`. Those earlier receipts are not claimed
as byte-identity receipts for the later Markdown contents. No broad test suite
was rerun for this read-only final review.

## Documentation and remaining boundary

The new PLAN section explicitly distinguishes PR #67's 26 successful selected
jobs and preserved earlier policy result from its independently observed merge
and PR #68's still-required fresh hosted gate against actual main. The ancestry
correction removes the superseded statement that #67 remained on hold, records
the restored source ref and stale connector base field, and preserves earlier
qualification as historical evidence. It records the scalar ownership repair
and original before/after counts,
the reviewed policy exception, the local failure/skip limitations, and the
separate source-export/package checks. COMPILER documents the scalar-structure
cleanup alongside the existing structure-array path. CHANGELOG keeps these
changes under the unreleased continuation and names PR #68's pending gate.

The documentation continues to preserve present-null whole-array SWAP/dot
limitations, malformed decimal/exponent/unclosed-array DATA residuals, explicit
empty-array DATA and continued-SWAP refusals, and unstable native-reference
cases. It makes no complete malformed-DATA parity claim. It does not claim a
release, deployment, or downstream supplier repin.

The remaining integration condition is the complete current-head/current-main
hosted qualification, with exact immutable checkout evidence and the existing
trusted integration policy. This final review identifies no additional code,
composition, inventory, or documentation blocker.
