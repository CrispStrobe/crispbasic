# PR #74 fresh-head qualification snapshot

## Observation: 2026-12-03 10:00:24 UTC

A fresh set of PR qualification runs is now scheduled for candidate `589d3ceac6b5caa6605291a89ba2f05aac608029`, after integrating actual current main. **The gate remains pending and held: 0/27 required jobs have succeeded, 18 are queued, and 9 dependent jobs are not created.**

This is one bounded snapshot. No retries, transitions, label edits, source edits, or remote mutations were performed by this review.

## Coherent current identity

Raw Git refs, raw PR REST metadata, and immutable Git objects agree:

| Item | Exact identity |
| --- | --- |
| Candidate head | `589d3ceac6b5caa6605291a89ba2f05aac608029` |
| Candidate parents | `8d834b1ab2306b3fe5e8ce0e8a914fcb8c669be5`, then `929b813348cb180917da95a5babfbf533310119c` |
| Current main | `929b813348cb180917da95a5babfbf533310119c` |
| Current test merge | `bba6aaed3bf4c90d1b3ec4cee98be1d9571378f9` |
| Test-merge parents | Current main, then candidate head |
| Candidate and test-merge tree | `774c33cde4cd2d0d7e9cb741b6e75226e1ee0245` |

The previous reviewed candidate had exactly the same tree. This refresh incorporates main's PR #73 merge into the branch history without changing any source, test, workflow, documentation, or other tree content.

The raw PR metadata now reports the actual current main, resolving the earlier stale-base discrepancy. This identity proof does not depend on mutable workflow run base associations.

The main commit object was fetched during the prior supplemental investigation and is reused here by its immutable SHA. Current main itself was independently confirmed again through raw Git refs in this fresh snapshot.

## Fresh selected workflows

| Workflow | Run | Required job state |
| --- | ---: | --- |
| Native and WASM runtimes | 47081544546 | 6 queued; 9 dependent jobs not created |
| ARM CPU emulation | 47081544556 | 2 queued |
| Full SDL bundles | 47081544892 | 8 queued |
| Windows WebAssembly | 47081544746 | 1 queued |
| Compact CPUs | 47081544574 | 1 queued |

These are fresh `pull_request` runs for the new head, all on their first attempt. The nine dependent jobs are five portable CLI matrix destinations and four native macOS/Windows C compiler destinations.

The direct-target workflow is outside the selected `ci:compiler` plus `ci:compact` scope and was skipped.

There are no successful selected jobs to audit. `checkout-proofs.json` explicitly records an empty proof list. **Queued metadata and equal content trees do not establish executed checkout evidence.** Every selected successful job must later prove its exact initial checkout against the actual then-current main/test merge.

## Veto and collection completeness

The PR is open, ready for review, mergeable, and labeled `ci:compiler`, `ci:compact`, and `hold`. GitHub reports `mergeable_state: unstable`.

All 9 workflow runs and all 37 Check Runs for the new head were retrieved. Twenty-one checks are queued and sixteen skipped; the three extra queued checks belong to the branch-push baseline run. Every check belongs to a known GitHub Actions suite. No independent check publisher, commit status, submitted review, inline review thread, or completed failure was present in the captured data.

The required-job inventory, absent checkout evidence, unstable state, and explicit hold still block integration. No inference is made that queued jobs will pass.

## Policy and historical context

The adjacent `refresh-policy-review` receipt explains why a same-head draft/ready transition could create a cancelled unexecuted release placeholder that actual main would retain as a veto. The real main integration instead produced a new head. Policy filters and GitHub collections identify runs by the new head; old-head cancellation records do not supply qualification or veto records for this head. No policy exception or label weakening was used.

The earlier `hosted-final-review` snapshots and main-advance supplement remain historical receipts. Their branch-preservation claims retain their original observation scope. This fresh snapshot reads only the current main, candidate branch, and PR merge refs.

## Files

- `summary.json`: all identities, consistency checks, all 27 required jobs and job IDs, scope and veto state.
- `checkout-proofs.json`: explicit absence of successful execution proofs.
- `runs.json`, `jobs-*.json`, `checks.json`: raw complete workflow/job/check responses.
- `pr.json`, `statuses.json`, `reviews.json`, `threads.json`: raw labels and other gate evidence.
- `head.json`, `merge.json`, `main-immutable-object.json`: immutable Git objects.
- `raw_refs.json`: raw Git command result.
- `time.json`: UTC observation timestamp.
- `SHA256SUMS`: hashes of every receipt in this directory.

No further polling was performed after this snapshot.
