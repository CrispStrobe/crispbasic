# PR #74 hosted qualification review

## Final candidate checkpoint — 2026-12-03 09:46:16 UTC

**Not qualified: 0/27 required jobs have succeeded.** All five selected workflows remain queued. Eighteen required jobs exist and are queued; nine dependent portable/native-C matrix jobs have not been created. The PR remains held, ready for review, mergeable, and has GitHub mergeable state `unstable`. No retries or remote mutations were made.

- Candidate: `8d834b1ab2306b3fe5e8ce0e8a914fcb8c669be5`.
- Candidate and test-merge tree: `774c33cde4cd2d0d7e9cb741b6e75226e1ee0245`.
- Test merge: `2622bdf8aac2ea13b5a3b40421bfcb55265a1b71`.
- Exact merge parents, in order: `d9d2bca72dffa72494dcc6e4711b8d82bd0e1c63`, `8d834b1ab2306b3fe5e8ce0e8a914fcb8c669be5`.
- Actual remote main remains `d9d2bca72dffa72494dcc6e4711b8d82bd0e1c63`.

The immutable Git commit objects independently establish the merge parents and tree; this conclusion does not rely on mutable workflow run PR-base metadata. The PR, main, and merge identity remained unchanged across the initial and later final-head snapshots. No successful executed jobs exist to audit, so the checkout-proofs file explicitly contains an empty list. Queued job identity is not execution evidence.

| Selected workflow | Run | Required job state |
| --- | ---: | --- |
| Native and WASM runtimes | 47078724606 | 6 queued, 9 dependent not created |
| ARM CPU emulation | 47078724569 | 2 queued |
| Full SDL bundles | 47078724571 | 8 queued |
| Windows WebAssembly | 47078724563 | 1 queued |
| Compact CPUs | 47078724631 | 1 queued |

All 37 Check Runs were fetched, using `filter=all`; 21 are queued and 16 skipped. They all belong to known GitHub Actions suites in the complete nine-run inventory. The three extra queued checks belong to the branch-push baseline run and are not substitutes for PR test-merge qualification. No independent check publisher, commit status, submitted review, inline review thread, or completed failure was present in the snapshot. The explicitly selected pending/missing jobs and hold still block integration. This is a bounded observation, not a prediction that queued jobs will pass.

The final candidate differs from the previous checkpoint only in six Markdown files. The final ref comparison again confirms 157 refs with 154 unchanged; only the three session-owned repair/composition branches advanced. Every preexisting source branch, including PRs #68–#73, and main is unchanged.

The review used the exact main policy saved as `trusted-auto-merge-base.mjs`. Its required-job inventory and pinned-checkout parser are byte-identical to the candidate versions. The candidate's additional release-placeholder cancellation exception is not yet in main and was not used to waive any veto.

### Final evidence files

- `final-checkpoint-summary.json`: identities, all 27 required jobs, statuses, veto summary, complete collection counts.
- `final-checkpoint-checkout-proofs.json`: explicitly empty because no selected success executed.
- `final-checkpoint-{runs,pr,checks,statuses,reviews,threads,main,time}.json`: raw later snapshot.
- `final-checkpoint-jobs-*.json`: raw job responses for all nine runs.
- `final-initial-{head,merge,base}.json`: raw immutable Git objects and initial main ref.
- `final-initial-identities.json`: parsed immutable parent/tree identity.
- `final-initial-remote-heads.txt`, `final-initial-branch-comparison.json`: final ref preservation proof.
- `final-head-docs-diff.txt`: exact list of the six final Markdown-only changes.
- `trusted-policy.json`: policy hashes and equality boundary.

Monitoring stopped after the requested later checkpoint; no indefinite polling was performed.

---


## Historical checkpoint: 25f888b6

This snapshot was read at approximately 2026-12-03 09:40 UTC. It preserves the first selected qualification for head `25f888b6b51c64e4c1c97d4cefc8af8a833c9ab2`, candidate tree `4230528c8b86ce3eb556ae98c0903d8e25417d1c`, base `d9d2bca72dffa72494dcc6e4711b8d82bd0e1c63`, and GitHub test merge `fd32c1160fe4e65684eb32e8be55ef2420062a12`.

The parent subsequently advised that a final Markdown-only correction will supersede this head. No subsequent current-head polling has occurred yet. This historical snapshot cannot qualify a different head.

| Workflow | Selected run |
| --- | ---: |
| Native and WASM runtimes | 47077756309 |
| ARM CPU emulation | 47077756173 |
| Full SDL bundles | 47077756278 |
| Windows WebAssembly | 47077756017 |
| Compact CPUs | 47077756041 |

The selected `ci:compiler` plus `ci:compact` inventory contains **27 required jobs**. Eighteen jobs had been created and were queued; the nine dependent portable/native-C matrix jobs had not yet been created. There were no completed successful jobs and therefore no executed immutable checkout proofs to extract. The Direct target workflow was skipped under the selected labels and is not part of this inventory.

PR metadata was open, ready for review, mergeable, and explicitly labeled `hold`. Review submissions and inline review threads were empty. The commit-status connector returned an empty statuses collection. This does not independently enumerate every Check Run publisher; all selected Actions jobs are recorded separately. No all-checks-clean or gate-qualified claim is made.

The GitHub test-merge commit message identifies the exact candidate and base. It is an identity record, **not evidence that any queued job executed that merge**. Successful jobs must later be bound to the exact merge through their immutable initial pinned checkout logs.

## Branch preservation

The read-only remote ref comparison covers 157 refs at intake and 157 at this snapshot. 154 refs are unchanged. Only the three branches created/advanced by this session changed:

- `fix/em44-output-integrity-20261203`
- `fix/expression-temporaries-20261203`
- `work/expression-em44-followthrough-20261203`

All preexisting source heads, including PRs #68 through #73, and `main` remained identical. No branches were removed or added relative to that intake receipt.

## Evidence

- `initial-workflow-runs.json`, `initial-pr74.json`: raw connector responses.
- `initial-run-*-jobs.json`: all jobs returned for the five selected runs.
- `initial-required-inventory.json`: all 27 required names with current job IDs and status.
- `initial-issue.json`, `initial-reviews.json`, `initial-threads.json`, `initial-status.json`: label/review/status evidence.
- `initial-merge.json`: raw immutable test-merge commit response, including diff.
- `initial-remote_heads.txt`, `initial-branch-comparison.json`: remote refs and exact comparison.
- `initial-timestamp.json`: UTC clock receipt.

No retry, comment, label, review, branch, merge, or other remote mutation was performed by this review.
