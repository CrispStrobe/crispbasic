# Final current-head hosted snapshot — PR #72

Observed **2026-12-03 07:39:15 UTC**. This was read-only: no retry, dispatch,
merge, label change, ref update or production-file change was performed.

## Exact source identities

- Actual main: `d9d2bca72dffa72494dcc6e4711b8d82bd0e1c63`.
- PR #72 head: `922e49eda9bb80baedc3c45d9f947145b1ef601d`.
- Current test merge: `9744f3b61eac4a1e725fccbe2f056414589389aa`.
- The live Git main/merge refs agree with the connector's PR identities.
- PR #72 is open, ready, mergeable, and carries `ci:compiler` plus `hold`.

## Selected qualification

The exact main revision's `expectedJobs(['ci:compiler'])` inventory requires
**26 jobs**. At this snapshot:

| State | Selected jobs |
| --- | ---: |
| Succeeded | 0 |
| Failed | 0 |
| Running | 0 |
| Queued | 17 |
| Dependent jobs not created | 9 |

The nine missing dependent jobs are the five portable CLI matrix entries and
four native compiled-C entries. The direct/compact workflows were skipped
because that scope was not selected; those skips are not counted as successes.

No selected job had completed, so there is **no initial-checkout log proof**
for this head yet. Earlier heads and component successes are not qualification
for this candidate. This is incomplete, held qualification, not a passing gate.

Selected runs:

- [CI](https://github.com/CrispStrobe/crispbasic/actions/runs/47059033822)
- [ARM CPU](https://github.com/CrispStrobe/crispbasic/actions/runs/47059034042)
- [SDL](https://github.com/CrispStrobe/crispbasic/actions/runs/47059033827)
- [Windows WASM](https://github.com/CrispStrobe/crispbasic/actions/runs/47059033858)

## Open PRs and preserved refs

| PR | Head | Labels |
| --- | --- | --- |
| #68 | `66702a9752eaadaca0d5d6897bb91c6982ac85bc` | `ci:compiler`, `hold` |
| #69 | `df8625c955c7e3c7b87cea988fa611dcc63217f6` | `hold` |
| #70 | `47be323222056a31318ad55e1043de703ad9e3d0` | `ci:compiler`, `hold` |
| #71 | `74380c1b856c11efbe19cc7432fcb3d50e8ea30c` | `hold` |
| #72 | `922e49eda9bb80baedc3c45d9f947145b1ef601d` | `ci:compiler`, `hold` |

PR #72 had no submitted reviews or inline review threads. The combined-status
connector returned no commit status contexts; this is not a full inventory of
independent check runs.

The live inventory contains **152 branch heads**. Compared with the initial
150-head intake, the only additions are the parent's two scalar-call branches;
the shared-documentation branch advanced as expected. No prior branch was
removed, and main did not advance. #71's hold now prevents its independent
automatic integration while included in the continuation.

## Receipts and limits

- `qualification-snapshot.json`: connector-normalized PR/issue, review, run
  and job observations, plus live Git main/test-merge refs.
- `summary.json`: exact expected matrix, pending/missing job names, policy
  hash, branch differences and explicit incomplete status.
- `branch-heads.tsv`: full live remote-head inventory.
- `trusted-main-policy.mjs`: exact source of the policy at actual main;
  only its expected-job inventory was used. No candidate policy qualified
  itself, and no integration function or write API was invoked.

The connector removes some raw fields. This bounded receipt is not a replay
of all attempt/pages, independent checks or both complete integration
preflights. Any future integration still requires successful execution of
every selected job, correct immutable initial-checkout identities, the full
trusted-policy checks and current-head/current-main revalidation.
