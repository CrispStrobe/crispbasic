# Final intake: #63, #64 and #65

This is a read-only refresh on 2026-12-02. It changes no remote refs, labels,
workflow controls, PR state or repository source.

The main receipt ran from 20:30:13 to 20:30:46 UTC. #65 changed from draft to
ready at 20:30:47 UTC immediately afterward; the separately saved ready-state
supplements observe its new qualification runs through 20:31:22 UTC. The old
draft-run skips are not counted as expanded qualification.

| PR | Head | Exact base | Required executed successes | Remaining boundary |
| --- | --- | --- | ---: | --- |
| #63 | `5fa18dc08e538102ebafa10df3843505fd25343f` | main `7039cfc71244b340274905fa7d93f06b7da0b8d7` | 25 / 26 | Native compiled C on macOS ARM64 still queued |
| #64 | `6815a0ae957dc84b63a98ec187365305c2766445` | #63 branch at `5fa18dc08e538102ebafa10df3843505fd25343f` | 26 / 26 | Stacked-base evidence; retarget and requalify against resulting main after #63 |
| #65 | `bec83d63090b60c7fcab1f57d5997c3a336fcbd5` | #64 branch at `6815a0ae957dc84b63a98ec187365305c2766445` | 0 / 26 | Ready; 17 instantiated jobs queued, nine dependent jobs await WASM |

Main remains `7039cfc71244b340274905fa7d93f06b7da0b8d7`. All three PRs remain
open and unmerged. The selected runs are actual `pull_request` events with
matching head and base metadata.

## #63 pending job

Job `143750930111` in run `46937175101`, attempt 2, remained queued at
20:31:22 UTC. It had no assigned runner (`runner_id: 0`) and no steps. Its
creation time remains 20:17:18 UTC. The earlier saved cancellation annotations
identify hosted macOS ARM64 runner-capacity constraints; no new source/test
failure is observed. Full merge-policy revalidation remains necessary once
this last job succeeds. No merge is authorized by this incomplete snapshot.

## #65 ready-state runs

| Workflow | Run | Observed state |
| --- | ---: | --- |
| Native/WASM CI | 46964152458 | Queued; six jobs instantiated |
| ARM CPU emulation | 46964152381 | Queued; two jobs instantiated |
| Full SDL bundles | 46964152323 | Queued; eight jobs instantiated |
| Windows WASM | 46964152465 | Queued; one job instantiated |

The expected five portable CLI and four native compiler jobs depend on the
WASM build and had not been instantiated at this observation. They remain
required. All 26 names derive from the unchanged trusted main policy.

## Files

- `summary.json`: compact head/base, required result and readiness summary.
- `receipt-20261202T203013Z.json`: exact initial PR/run/job refresh; #65 still
  draft at its initial metadata read.
- `ready65-identities-and-queue.json`: fresh main, ready #65 identity, exact
  new PR-run metadata and remaining #63 queue state.
- `ready65-connector-jobs.json`: exact jobs in the four newly scheduled #65
  workflows. No passed qualification is inferred from queued jobs.
- `SHA256SUMS`: file hashes.
