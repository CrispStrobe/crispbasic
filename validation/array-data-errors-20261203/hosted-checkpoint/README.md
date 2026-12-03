# PR #67 hosted qualification and branch intake checkpoint

## Observed status

The latest hosted snapshot in this checkpoint was retrieved at
**2026-12-03 04:56:53.805 UTC**. [PR #67](https://github.com/CrispStrobe/crispbasic/pull/67)
remains open, ready for review, and labeled `ci:compiler` plus `hold`.

| Required selected jobs | Count |
| --- | ---: |
| Successful, with exact checkout identity independently verified | 2 |
| Running | 1 |
| Queued, with no assigned runner (`runner_id=0`) | 14 |
| Not yet created because their WASM prerequisite is queued | 9 |
| Total required by trusted policy | 26 |

No selected hosted job had failed. This is **2/26 completed qualification**,
not a completed hosted gate. The PR remains held; no merge is claimed. No
further hosted polling was performed after finalizing this requested checkpoint.

## Exact source and integration identities

| Identity | Value |
| --- | --- |
| Candidate head | `d8b3d04fb40d4ac763aed95e39ee4ed907f29c55` |
| Actual main / PR base | `327213a483cbf32cc7450bca300b26ceae20a1de` |
| Synthetic PR merge | `6a858604d0c5300e8dddbeb5d3caa3b4ff906f0a` |
| Candidate and synthetic merge tree | `c170cb8072a886f93152a733885be9f0726b9fa3` |

The fetched synthetic Git commit has ordered parents **base, then candidate**.
Its actual Git tree equals the candidate tree. PR metadata and the independently
read main ref agree. `synthetic-merge.json` and `integration-identity.json`
preserve these identities.

## Hosted runs and progress

All four selected runs were created at **04:49:04 UTC**. Their API
`run_started_at` also says 04:49:04, which is not evidence that a runner
executed a job. GitHub likewise supplies `started_at` on queued jobs; the
saved job states, empty step lists and `runner_id=0` distinguish those entries
from actual execution.

| Workflow | Run | Observed executed progress |
| --- | --- | --- |
| General CI | [47038016127](https://github.com/CrispStrobe/crispbasic/actions/runs/47038016127) | Six initial jobs queued; nine dependent compiler/portable jobs absent |
| ARM CPU | [47038015925](https://github.com/CrispStrobe/crispbasic/actions/runs/47038015925) | Both CPU jobs queued |
| SDL | [47038015988](https://github.com/CrispStrobe/crispbasic/actions/runs/47038015988) | Linux ARM64 and Windows x64 successful; six others queued |
| Windows WASM | [47038015766](https://github.com/CrispStrobe/crispbasic/actions/runs/47038015766) | Running the full SDL WASM builds through the three Windows Python entry points |

The successful Windows x64 SDL job
[144019014490](https://github.com/CrispStrobe/crispbasic/actions/runs/47038015988/job/144019014490)
started at **04:50:01** and completed at **04:53:06 UTC**. Its Linux ARM64 SDL
sibling [144019014321](https://github.com/CrispStrobe/crispbasic/actions/runs/47038015988/job/144019014321)
started at **04:53:11** and completed at **04:54:19 UTC**. The Windows WASM job
started at **04:54:27 UTC**; its active full-SDL step started at **04:55:58**.

`snapshot-04.json` retains raw run creation/start/update fields, job
creation/start/completion fields, assigned-runner fields and each step's
progress. Earlier snapshots retain the observed progression without relabeling
them as later results. `summary.json` gives the exact pending-job inventory.

## Checkout validation

The reviewer extracted `.github/scripts/auto-merge.mjs` from trusted actual
main `327213a`, not from the candidate. The policy's SHA-256 is
`b1df068c3267fd3ba9b2b8a9ceb836f9c69fd187f2f551ac376df30da2447bd3`.
Its `expectedJobs` function selects 26 jobs for the observed labels.

For each successful job, its immutable GitHub log was retrieved and the complete
initial checkout section plus the following step boundary was retained.
The actual trusted `checkoutShaFromLog` function accepted both excerpts and
returned exactly `6a858604d0c5300e8dddbeb5d3caa3b4ff906f0a`. It checks the
initial pinned action, repository, fetched PR merge ref, checkout command and
reported commit before candidate commands execute.

- `checkout-144019014321.log`: Linux ARM64 SDL checkout excerpt.
- `checkout-144019014490.log`: Windows x64 SDL checkout excerpt.
- `validated-checkouts.json`: exact identities and excerpt SHA-256 receipts.
- `trusted-auto-merge.mjs`: the reviewed main-policy source.
- `expected-jobs.json`: selected job inventory from that policy.

These two successful checkouts do not qualify any unexecuted job or another
candidate/base. No label, PR, workflow run or remote ref was mutated by this
monitoring task.

## Remote-head preservation and intake classification

The exact original inventory is retained as `remote-heads-before.txt`; its
SHA-256 is `2f5c979cf8e4c8729e89e6faf59d260a9dbd0a2d4ec4ed8c1302270f57383786`.
The final remote-head read contains **139 heads**. All **134 original heads
remain present at their original SHA**, with no missing or changed original ref.
The five additions are the composed work branch, the two component work
branches, the restored #66 source branch, and the new evidence branch.

`remote-heads-current.txt` and `remote-heads-comparison.json` preserve the exact
values. The evidence branch was at `3b7cbfc936d2ebf58763265769d1788d98724d62`
when this remote-head inventory was read; subsequent evidence-only checkpoints
may advance that new branch without changing the original-head preservation
claim.

Of the original 134 heads, 27 are not ancestors of main. Their classification,
including every exact ref/SHA and reason, is in `original-head-classification.json`:

| Original non-ancestor class | Heads | Disposition |
| --- | ---: | --- |
| Evidence-only | 22 | Retain qualification receipts |
| Historical desktop qualification/composition | 3 | Useful implementation already integrated; preserve older evidence |
| Superseded #54 matrix proposal | 1 | Preserve source; its narrower runtime must not replace qualified #53 |
| Windows file-record/setjmp diagnostic | 1 | Preserve reproducer for failures fixed through #63 |

No additional production lane overlapped this array/DATA continuation. In
particular, importing older desktop snapshots would regress later Windows
CMake path normalization. Historical non-ancestor heads are not an instruction
to merge superseded implementations.
