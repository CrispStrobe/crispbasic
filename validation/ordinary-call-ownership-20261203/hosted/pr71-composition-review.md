# Read-only PR #71 / #72 composition review

Compared #71 `74380c1b856c11efbe19cc7432fcb3d50e8ea30c` with #72
`bd3932f32b246d5347fd8be89799923f3a764a46`, using actual main
`d9d2bca72dffa72494dcc6e4711b8d82bd0e1c63` as the common base.
`git merge-tree <base> <ours> <theirs>` made no worktree or ref mutation.
Its complete output is `pr71-composition-merge-tree.txt`.

## Recommendation

Preserve #71's exact history in the combined compiler continuation, resolve
the two bounded PLAN conflicts, and qualify the resulting current candidate
against actual main. The documentation adds approved shared EM/64-bit scope;
it does not alter compiler, runtime, tests, workflows, pins or release versions.
Keep the original documentation branch available. This review made no remote
label/ref changes and no source edits.

## Scope and merge behavior

#71 changes exactly seven Markdown files: `.github/README.md`,
`ACK-INTEGRATION.md`, `ARCHITECTURE.md`, `PLAN.md`, `README.md`,
`docs/README.md`, and new `docs/ack-em-roadmap.md`.

Only `PLAN.md` has textual conflicts, in two regions. The `.github/README.md`
intro/routes refresh auto-composes with #72's retained #68 integration-policy
documentation. The other five documentation files merge without overlap.
No non-Markdown file from #72 is touched by #71.

1. **Current status after the #66 paragraph.** #71 replaces the old #66
   summary while #72 inserts the detailed #67/#68/#70 and ordinary-call
   continuation immediately there. Preserve the complete #72 continuation
   and its failure/evidence boundaries; retain #71's new Active intake
   heading/table and SC/EM/W64 roadmap index. Modernize the short historical
   #66 paragraph without discarding the newly inserted continuation.
2. **Priority 14 after the #67 fixture description.** Retain #71's correct
   statement that #67 already passed its own 26-job gate and merged as
   `d9d2bca`. Retain #72's present-null binding continuation and its current
   residual boundaries. Do not restore #71's obsolete statements that
   present-null SWAP is still rejected and left-null dot still reports 14.
   Preserve the ordinary-call/RETURN correction, expression-temporary
   residual and scalar-structure continuation that follow.

## Small status follow-through needed

- Add #72 as the active combined candidate in PLAN's new intake table,
  preserving #68–#70 as included original sources and showing their exact
  historical scope. Record #71 as included planning/documentation work.
- In `ACK-INTEGRATION.md`'s new current-development paragraph and
  `docs/ack-em-roadmap.md`'s implementation-order step, name the #72
  continuation alongside the preserved #68–#70 histories.
- In `docs/ack-em-roadmap.md`'s EM04 error-cleanup scope, replace the vague
  later ordinary-scalar-call residual wording with the distinction between
  the call/RETURN boundary corrections and the still-open nested-expression
  temporary ownership residual. Preserve the original counterexamples.
- Scope references in PLAN priorities 14/16 can include #72 so future
  lowering work adopts these fixes instead of reproducing them.

All new EM/64-bit capability checklists remain planned, with ownership,
qualification and consumer boundaries intact. Main, downstream supplier
`944b88cc`, and release state remain separate.

## Qualification implication

#71 presently has no hold label, no submitted reviews and no inline review
threads; all three baseline jobs were queued at the saved 07:29:24 UTC
snapshot. Its seven Markdown files qualify for the trusted-main three-job
baseline policy. Once fully qualified, automatic integration may advance
main independently. The parent should coordinate that included component
before relying on #72's current-base results. The combined new head requires
its own complete selected 26-job current-head/current-main gate and immutable
checkout evidence. Candidate policy code must not qualify its own merge.
