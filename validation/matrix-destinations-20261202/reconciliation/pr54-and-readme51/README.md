# Reconcile the independent matrix proposal and README refresh

This read-only review compares public [PR #54](https://github.com/CrispStrobe/crispbasic/pull/54)
at `7f17d77ed3ca408f5659eaaa794edfdb292cbe47` with qualified main
`944b88cc20b0e32944dd66f010fce2d395cec4c1`, tree
`ce9400d9578710b80895956d70e28199deff3509`. It also checks the one-file README
refresh in [PR #51](https://github.com/CrispStrobe/crispbasic/pull/51), head
`ffaa07d4f56bb76da5e69d66860c73389288ea07`. Both source branches existed at
their expected heads in the [07:08:55 UTC observation](refs-and-scope.json).
The review changed no implementation, remote branch ref or pull-request state.

## PR #54: the runtime is superseded

The [actual PR change](pr54-change.patch) is based on the old qualified main
`8353c95b4faad6765332f9aaf2a93e8ca8860235`. It accepts additional singleton
row/column destinations, but the merged #53 implementation already accepts
all of those cases using the destination's total element count.

Selecting #54's runtime over the merged implementation would restore narrower
rules. The [runtime comparison against current main](pr54-runtime-vs-main.patch)
shows the differences directly:

| Existing qualified behavior | Effect of #54's rule |
| --- | --- |
| A multirow, multicolumn product stored in a flat destination of equal total size | Rejected unless one product axis is a singleton |
| A rank-two destination reshaped to different bounds but equal total size | Rejected unless bounds exactly match the product's row/column layout |
| Rank-three destinations with the correct total size | Always rejected |
| Numeric destination type different from the matching operand types | Rejected before the existing checked final store conversion |

These are supported by the already qualified `matrixDestinationCases` and
the retained native/WASM parity, conversion and refusal evidence in the
[parent report](../../README.md). No broad suite rerun is needed to establish
that the narrower guard does not replace the proven contract. The old branch
does not contain #53's added tests because it predates that merge; this is a
history difference, not a claim that its author intentionally deleted them.

## The added fixture is useful optional coverage

Only #54's new public fixture was executed during this review. Both exact
qualified native/WASM reference engines and both freshly generated GCC
profiles passed, producing exactly `49,26,62,40,52,23\r\n`; generated programs
exited zero with empty stderr. The [targeted execution record](fixture-execution.json)
preserves the source, expected bytes, asset identities and all four outcomes.
It ran on the unchanged qualified #53 compiler tree, identical to merged main.

The most useful explicit new variant is a `2D(1×k) · 2D(k×1)` product stored
in a rank-one scalar destination. The fixture also spells out rank-two
singleton row/column destinations for vector/matrix products. The existing
tests cover the underlying count-based behavior with stronger reshaped and
rank-three examples, so this fixture demonstrates no missing implementation.

Recommendation: retain the #54 source branch/history, classify its runtime as
superseded, and preserve the fixture as an optional future test-only addition.
Do not replace the merged runtime or extract a new source change as part of
this reconciliation. A later test-only change can retain its attribution and
follow the ordinary qualification gate.

## PR #51: one platform clarification

The [README-only patch](pr51-readme.patch) agrees with current compiler and
platform contracts after one clarification: each mention of opt-in native
compiled SDL graphics should explicitly say **Linux and macOS**, retaining
the native Windows pipe-transport refusal. This applies to its overview
bullet, compiler capability paragraph and interactive graphics paragraph.

No additional inaccurate claim was found. Windows ARM64 SDL interpreter
packaging is now qualified. Developer ID signing/notarization is described
as optional hooks, without claiming a completed credentialed qualification.
The language additions and native byte-stream file-I/O summary match the
documented subset, including default refusal and the separate `PRINT#` /
`INPUT#` refusal. Compact-target limitations remain in the linked contracts.

Preserving the exact README branch as a parent of the status-documentation
integration, with that platform wording clarified, avoids duplicate history.
This recommendation does not alter or merge either independent PR.
