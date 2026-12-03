# Independent review: cancelled optional release placeholder

## Reviewed revision and conclusion

Reviewed policy checkpoint `a317dbef48c1e345134c8c75bb0b5633585e9e74` against
trusted main `327213a483cbf32cc7450bca300b26ceae20a1de` in the isolated
`crispbasic-merge-policy` worktree. No remaining concrete blocker was found.
The review inspected the entire evidence-selection and integration path, the
release workflow selector, the regression tests, and PR #67's preserved raw
metadata and checkout receipts. No merge or remote mutation was performed by
this review.

Reviewed policy Git blob: `6550971f6caf00e427475d2b798e0584b4aa79a3`.
Policy SHA-256: `bd1f12ececb983c0ba6057072a54fdd1c1037e06fb069b2af518ac2aacb384ac`.
Reviewed tests Git blob: `b196e5e6af7201536c34b60effa81a4ba4b0f6cd`.

## Observed defect and narrow scope

The preserved PR #67 evidence reports candidate
`d8b3d04fb40d4ac763aed95e39ee4ed907f29c55`, base
`327213a483cbf32cc7450bca300b26ceae20a1de`, and test merge
`6a858604d0c5300e8dddbeb5d3caa3b4ff906f0a`.

The original trusted evaluator retains the cancelled `release` job
`144019019416` from run `47037977893`, despite three newer skipped release
placeholders. The raw record has no runner, no steps, and identical
`2026-12-03T04:49:05Z` start/end timestamps. The actual workflow selector excludes
release execution on pull requests; it permits tag pushes and explicit manual
release dry runs. The unchanged original policy returns exactly:

```
Qualification cancelled: .github/workflows/ci.yml: release
```

The correction ignores only an unselected job named exactly `release` in
`.github/workflows/ci.yml`, after current PR/repository/head/base and job
run/head checks. It additionally requires a completed cancellation, a positive
safe integer job ID, explicit null runner ID and name, an empty steps array,
and equal calendar-valid ISO timestamps. This ignored record supplies no
successful qualification.

The exception does not replace or suppress earlier executed release failure
records. It does not apply to a selected job, unknown job, different workflow,
actual release failure, executed cancellation, or incomplete metadata. The
latest workflow status remains an independent veto. Selected jobs still need
the exact test-merge checkout log, and external checks, commit statuses,
review decisions, holds, integration identity, and both preflights retain their
existing paths.

## Review findings repaired before acceptance

1. `Date.parse` alone normalizes impossible calendar dates, for example
   `2026-02-31T04:49:05Z`. The first draft could therefore ignore a malformed
   record. Commit `f410349` adds a calendar round-trip check and invalid
   date/month/hour tests, plus valid leap-day and fractional timestamp controls.
2. The first draft did not require a valid job ID before ignoring the record.
   Commit `a317dbe` requires a positive safe integer and adds missing, zero,
   string, and unsafe-ID mutations. Existing run/head identity checks remain
   before the exception.

Both findings were identified by source review; the date-normalization issue
was also reproduced directly. The independent metadata mutations rechecked
both after repair. No production code was changed by the reviewer.

## Validation

Command:

```
node --test .github/tests/*.test.mjs
```

Result: **106 passed, 0 failed, 0 skipped**. The preserved log is
`policy-review-tests.log`.

The separate `policy-review-probe.mjs` reads PR #67's original raw metadata,
validates the merge parents, and verifies all 26 checkout excerpt hashes,
lengths, and parsed merge identities. It confirms the original policy's
unchanged blocker before evaluating the candidate. It then applies 19
independent positive/negative cases to copies of those actual records:

- The unchanged optional placeholder evidence.
- Actual release failure, runner assignment, executed step, absent runner
  metadata, wrong job/run identity, and nonzero duration.
- An impossible calendar date and absent/zero/string/unsafe job IDs.
- Missing selected execution and stale selected checkout identity.
- A request-changes review, an independent failing release check, and a
  failing commit status.

All **19 cases passed** their expected blocked/unblocked result. The preserved
results are `policy-review-mutations.json`; the original metadata was not
modified. An empty evidence-reason list under the proposed policy is not a
claim that the held PR is eligible under the currently trusted policy.

## Integration boundary

This review is not a waiver of main's existing blocker and does not authorize
using candidate policy code to qualify its own merge. The root continuation
will compose the reviewed policy repair with the scalar-structure candidate
and PR #67 ancestry, then require a fresh complete 26-job qualification under
the still-trusted main policy before integration. Earlier PR #67 successes
remain evidence for that earlier candidate and are not relabelled as evidence
for the composed candidate.
