# Numeric DATA and absent-array read identity review

This work uses CrispBASIC's original compiler sources and live pinned native
and WASM interpreter sessions as black-box behavioral oracles. No interpreter
parser, tokenizer or evaluator source was inspected or copied.

## Correction and evidence

The complete original `read-data-builtin-error` program from the #65 review is
retained byte-for-byte in `tests/compiler-data-error-cases.mjs`. It includes the
earlier paired continuation, READ at BASIC line 70 and `DATA SQR(-1)` at line
200. Both references output `26:200:No such variable`; baseline generated native
and binary64 output error 14. `baseline-original-test.log` preserves both
original failing assertions, and `original-preservation.json` verifies source
identity against the prior immutable evidence branch.

Numeric DATA is already parsed as un-tokenized text: `SQR(-1)` is an array
lookup, not a builtin invocation. The defect was failure to distinguish an
absent array name from an existing but null array. The compiler now checks
read lookup before evaluating any subscript; ordinary reads and DATA share
this path. Lowercase dimensioned names, case sensitivity, named scalar versus
array identity, index errors, string READs, RESTORE and successful caller-cursor
restoration remain anchored by both interpreters.

A first nine-line guard passed the original focused suites but the extended
lifecycle audit found regressions after a failed write or a returned LOCAL
binding. The references retain the created null name in both cases. Those
counterexamples are preserved in `extra-data.json` and the final fixture set.
The paired correction explicitly creates a null name at creating destination
lookup and before DIM bounds; null-name preservation in `cb_local_array` is
unconditional. Ordinary reads and slice updates require existing names, while
assignment, READ/INPUT and RETURN destinations create them. The composed root
also marks whole-array expression destinations before their snapshot. Existing
formal, PRIVATE and RETURN-whole-array null bindings retain their contracts.

## Verification

The tested composed implementation was `50fe8fd44f37fb8889d69e85ee22c579bb407693`.
The two compiler-file blob identities matched that commit after execution;
`composed-summary.json` also records SHA-256 identities for source and tests.

- The original pre-lifecycle fix passed all 85 existing/new native and WASM
  DATA tests; `data-initial-fix-tests.log` records that historical checkpoint.
- The final 40 fixed fixtures are registered in the existing native/WASM DATA
  suites. Root separately runs the full composed differential gate.
- All five new core tests passed without skips on the composed implementation.
  They cover the unchanged 21 C99/13 compact target boundary, 20 fixed-anchor
  ASan/UBSan executions and four additional allocation-count executions across
  both numeric profiles. Live allocation counts remain equal after one and 25
  caught READ failures.
- These address/undefined-behavior checks use the repository's existing local
  `detect_leaks=0` diagnostic mode. The independent live-allocation plateau
  checks do not replace the required full-strength hosted LeakSanitizer gate.
- The extended composed black-box audit contains 31 programs: 25 match on all
  four routes, four preserve pre-existing mismatches and two retain explicit
  compiler refusals. It is not reported as an all-passing qualification suite.

Commands:

```sh
node --test tests/compiler-data.test.mjs tests/compiler-data-wasm.test.mjs
node --test tests/compiler-data-error-core.test.mjs
node probe-composed-data-extra.mjs
node probe-composed-data-lifecycle.mjs
node probe-composed-data-continued.mjs
```

The exploratory scripts use relative source imports targeting the recorded
scratch checkout; the emitted JSON files retain every exact source, route
result and output byte string for replay or adaptation.

## Explicit deferred observations

The initial `baseline-data.json` also preserves string-valued array-subscript
conversion returning generic error 255 instead of reference error 6. This is a
separate existing integer-conversion mapping, not an absent-name error.

The composed lifecycle audit preserves these further existing differences:

- An undefined element in the tested SWAP syntax yields reference error 5
  (`Missing ,`) while generated code yields 14. Neither reference creates that
  unknown name, so the subsequent read correctly remains error 26.
- The tested undefined `SUM(a())` form yields reference error 27 (`Missing )`)
  while generated code yields 14; the subsequent read remains error 26.
- An undefined `DIM(a())` query yields reference error 26 while generated code
  yields 14; the subsequent ordinary read now correctly yields 26.
- A write whose index begins on a continued record yields error 14 at BASIC
  line 70 in both references; the generated program reports line 20. Both
  retain the created null name, so the later read yields error 14 at line 90.

The last two continuation probes, which split the variable name from its
opening parenthesis or continue a MID$ assignment, retain documented explicit
compiler refusals. No original probe was replaced by a reduced passing source,
no assertion or time/output budget was weakened, and no deferred mismatch is
represented as qualified behavior.
