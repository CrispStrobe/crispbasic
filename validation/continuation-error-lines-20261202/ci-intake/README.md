# Read-only CI review for CrispBASIC #63 and #64

This review observed the remote repository on 2026-12-02 and made no remote
mutations. `ci-receipt-20261202T202023Z.json` retains the source and integration
identities, all required job names and observed results, complete job attempts,
workflow event/base metadata, check results, reviews and commit statuses.
The collection completed after the start timestamp embedded in its filename;
its `observed_at` and `completed_at` fields identify that interval.

## Integration #63

- Head: `5fa18dc08e538102ebafa10df3843505fd25343f`.
- Main base: `7039cfc71244b340274905fa7d93f06b7da0b8d7`.
- Synthetic merge: `cfcd760cc485fca854950aee08bb76725e813e2a`.
- Synthetic parents are exactly the main base followed by the candidate head.
- Synthetic and candidate trees both equal
  `19a2ff6e3d3527ce157a7695ee413950aa7acf77`.
- All four selected workflows are actual `pull_request` runs against those
  exact identities. Manual dispatch and push results do not count.
- 25 of the 26 required executed jobs succeeded. The remaining job is
  `Native compiled C on macOS arm64`, run `46937175101`, attempt 2,
  job `143750930111`, observed queued. This blocks integration.
- No hold label, review request for changes or commit-status veto was observed.
  Both PRs carried `ci:compiler`.

| Workflow | Run | Required results at observation |
| --- | ---: | --- |
| Main native/WASM CI | 46937175101 | 14 success, one queued; two unselected placeholders skipped |
| ARM CPU emulation | 46937174981 | Two success |
| Full SDL bundles | 46937175004 | Eight success |
| Windows WASM | 46937174924 | One success |

The native ARM64 compiler job succeeded on the corrected head, so the existing
`RESTORE ERROR` repair has actual ARM host execution in this PR run. This does
not remove the separate missing macOS execution requirement.

## macOS queue diagnosis

The earlier attempt's macOS ARM64 job `143724021790` was created at
19:38:42 UTC and cancelled at 20:15:48 UTC. Its runner ID was zero, its runner
name was empty, and it had no steps. GitHub's exact retained annotations state:

> The job was not acquired by Runner of type hosted even after multiple attempts

> Due to capacity constraints, jobs targeting macOS arm64 runners may experience longer queue times.

These are runner-capacity failures before any test execution. The original log
download returned `BlobNotFound`; that failure is preserved separately and no
test log is inferred. The queued replacement `143750930111` was created at
20:17:18 UTC, requested `macos-15`, and also had no assigned runner or steps
at observation. No workflow, timeout, assertion or platform selector was changed.

## Stacked debugger #64

- Head: `6815a0ae957dc84b63a98ec187365305c2766445`.
- Base: `work/debug-release-followthrough-20261202` at `5fa18dc08e538102ebafa10df3843505fd25343f`.
- Synthetic merge: `79297af116252e7a7ffd3606ed0925b9cb2379ac`.
- Exact parents are the stacked base and candidate head. The synthetic and
  candidate trees equal `0ab6e786c44249daae665c6c61de29dda53ea1fd`.
- All 26 selected jobs succeeded on that stacked base. These results do not
  qualify #63 and do not establish qualification against a future main base.

| Workflow | Run | Required results |
| --- | ---: | --- |
| Main native/WASM CI | 46940272487 | Fifteen success |
| ARM CPU emulation | 46940272338 | Two success |
| Full SDL bundles | 46940272601 | Eight success |
| Windows WASM | 46940272359 | One success |

The trusted main policy requires same-repository head and `main` base. #63 must
first integrate after its complete gate succeeds; #64 then needs main retargeting
and actual qualification against the resulting main commit before integration.

## Branch reconciliation

The clone's complete remote branch census had no source commit newer than
#64 head `6815a0a`; `d7316ee8` was its later evidence checkpoint. No independent
continued-DIV / `ERL` repair branch was present. The existing diagnostic Windows
record branch remains complementary and separate. Prior component branches and
evidence histories should remain intact.

The unmodified trusted policy is `.github/scripts/auto-merge.mjs` at main
`7039cfc7`. Its 26-name `ci:compiler` inventory was loaded directly for the
receipt. Every final merge still requires a fresh head/base, review, label,
check/status, complete workflow-attempt and synthetic-parent review; this
snapshot is an observation, not an instruction to bypass that policy.

## Trusted policy replay

`trusted-policy-replay.json` records a read-only call to the existing
`evaluateEvidence` and `ineligibleReason` exports. The fresh identity supplement
verified that every captured workflow's path, event, head, status, conclusion,
attempt count and check-suite identity still matched the preserved receipt.
The only #63 evidence reasons were its queued workflow and queued macOS ARM64
job. GitHub also reported #63 `mergeable_state: unstable`, consistent with the
unfinished gate. #64 was ineligible because its base is not main; its 26
successful stacked-base jobs correctly supplied none of the required
current-main evidence. No merge function or API mutation was invoked.

At 20:22:38 UTC, the queue recheck still showed no runner and no steps for the
remaining job. Exact metadata is retained in `queued-job-recheck.json`.
