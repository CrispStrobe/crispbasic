# Current-base qualification refresh: trigger and concurrency review

This is a read-only review of the workflow files at candidate `8d834b1ab2306b3fe5e8ce0e8a914fcb8c669be5` and the actual observed main policy at `929b813348cb180917da95a5babfbf533310119c`. It performs no GitHub transition or workflow retry and makes no hosted qualification claim.

## Existing triggers

All five selected workflows explicitly accept `pull_request` activity types `opened`, `synchronize`, `reopened`, `ready_for_review`, and `labeled`.

A fresh non-label event such as `ready_for_review` or `synchronize` schedules the complete 27-job selection when the PR is ready and retains `ci:compiler` plus `ci:compact`. A ready PR would need a draft/ready transition to produce another `ready_for_review` event.

A label-only refresh is incomplete: `ci.yml`'s required `source` job explicitly has `if: github.event.action != 'labeled'`. The history and board jobs do not have that condition, but their execution cannot replace the separate required source job.

`workflow_dispatch` is supported for manual testing, but the trusted policy's `currentIntegration` accepts only `run.event === 'pull_request'`. A dispatch therefore cannot replace the PR's current-base qualification.

GitHub documents that a new pull-request event uses the latest PR merge commit. Conversely, rerunning an existing workflow retains that original event's `GITHUB_SHA` and `GITHUB_REF`; rerunning a run tied to an old merge does not refresh its identity.

## Same-head cancellation limitation

The selected workflows use concurrency keys shaped like:

```
workflow + ref + event_name + (labeled ? label : update) + label.name-or-none
```

For non-tag PR events, cancellation of an existing run in the group is enabled. Thus a draft/ready transition for the same head can cancel the already queued `pull_request-update-none` run.

The main policy handles ordinary selected-job cancellations correctly: a later matching job with a higher job ID supersedes the older result, and a cancellation never supplies successful execution or checkout proof.

A separate known bookkeeping case remains: cancelling an unscheduled `ci.yml` run can produce a cancelled `release` placeholder. The release job is not selected for PRs; later normal PR runs skip it. Main's evaluator ignores the later skipped record, retains the older cancelled record, and reports:

```
Qualification cancelled: .github/workflows/ci.yml: release
```

The candidate contains a narrow exception for an explicit no-runner, empty-step, zero-duration cancelled release placeholder. **Actual main does not contain that exception**, and this review does not apply candidate policy to authorize integration.

This is a potential same-head refresh limitation, not a claim that PR #74 has already acquired such a cancellation record. No additional workflow polling was performed.

## Independent policy verification

The saved standalone `verify-policy.mjs` uses both immutable policy versions with synthetic evidence:

1. All 27 new selected jobs successful on the current merge, plus an older cancelled selected source job: main's qualification evaluator returns no qualification-specific veto.
2. The same evidence plus an older cancelled unexecuted release placeholder and a later skipped release: main returns the cancellation veto above.
3. Candidate policy returns no qualification-specific veto for that narrow placeholder shape.

The separate eligibility check continues to return `PR is on hold`. Synthetic successful jobs are deliberately hypothetical; this result does not represent hosted execution or remove the real hold.

## Source-preserving new-head option

Integrating actual current main into the candidate with a real merge commit can preserve the entire tree while changing commit ancestry and head identity. Its new `synchronize` event is an existing supported trigger. The policy queries workflow runs by the new head SHA and additionally checks each run/job identity, so cancelled records tied to the previous head are not reused as new-head qualification or veto records.

The new head still requires all 27 successful current-main jobs, immutable initial checkout evidence, and all existing eligibility/review/check constraints. At the end of this read-only review, the parent was preparing this integration; its eventual head and hosted results are outside this receipt.

## Evidence and sources

- `source-identities.json`: immutable commit paths and SHA-256 fingerprints.
- `main-auto-merge.mjs`, `candidate-auto-merge.mjs`: exact policy source copies.
- `workflow-trigger-excerpts.txt`: relevant numbered lines from the five immutable workflow files.
- `verify-policy.mjs`, `verification.json`: reproducible synthetic comparison and output.
- [GitHub: Events that trigger workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#pull_request).
- [GitHub: Re-running workflows and jobs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs).
