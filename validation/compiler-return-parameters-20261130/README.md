# Scalar RETURN parameters — 2026-11-30

## Scope

Continue the independent CrispBASIC compiler with scalar `RETURN` parameters in
`PROC` and `FN` definitions. Implement the pinned BBCSDL observable copy-in and
copy-out behavior, including typed conversion, captured destinations, dynamic
scopes, recursion, string ownership and mapped errors. Whole-array RETURN
parameters remain explicitly outside this increment. Compact C89 retains its
existing refusal of procedure/function definitions.

## Reconciliation before implementation

- Public main: `a08c3e47e171bf14e8b120f5e9238ab7e2ab27bd`, compiler PR #19 merged.
- All 45 public branches were inventoried. Every implementation branch is
  already an ancestor of main; eight remaining branches contain only validation
  archives. No compiler work is duplicated or silently discarded.
- Companion corpus PR #6 was retargeted to main and merged with its entire
  #1–#6 history as `ce92a3af71159cbc1c23c3236d60ae7efa24525f`. Its seven-job
  qualification [46395437202](https://github.com/CrispStrobe/bbcbasic/actions/runs/46395437202)
  passed. The reviewed merge candidate retained tree
  `968595cfbc6db9fdc74529c40b58fb1c8ecde911`.
- Both repositories have main and no master branch. Built-in auto-merge is
  disabled; expected-head merges after green qualification preserve the user's
  requested condition without changing branch rules.

## Baseline and prospective scope

The last qualified text census accepted 243/1,040 originals per C99 profile,
with 486 host builds and 104 exact interpreter comparisons. The original
1,620-file census also includes 580 format exclusions.

A syntax-only frontier investigation found six complete scalar RETURN
programs. Five finish under the existing independent interpreter budgets;
one is an unbounded output loop and remains build-only. These are prospective
coverage findings, not completed compiler qualification. Private original
sources, derivatives and execution output remain in the private corpus repo.

## Required completion gates

1. Independent native and binary64/WASM differential fixtures, including
   aliasing, typed copyback, error order and source lines.
2. Core and existing compiler regressions; meaningful memory-safety checks.
3. Complete unchanged-source corpus census with no acceptance regressions and
   exact comparison of the five bounded new originals.
4. Relevant hosted compiler and target workflows at the published revision.
5. Incremental remote commits, final expected-head integration when green, and
   verified main references.

Status: implementation and qualification in progress. This checkpoint records
reconciled inputs and scope; it does not claim new passing tests.
