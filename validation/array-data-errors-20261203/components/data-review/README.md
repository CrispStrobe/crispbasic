# Independent DATA deferred-error review

## Reviewed result

No new blocker found in implementation `2774c08da57d72f7564062836dd1bf4fd8bc63a1`.
The later `3400a931b9a39953ee0f56f92bdea9948839ddc0` changes tests only.
This review made no tracked source edits and read no interpreter implementation.
Native and WASM interpreters were used only as live behavioral oracles.

| Reviewed source | SHA-256 |
| --- | --- |
| `src/compiler/index.mjs` | `5ec3b9e970552b4aceef9385051059171c8a9a89796cb2795e403d868796b7a5` |
| `src/compiler/runtime.mjs` | `16b6da549be8a4fe26162b93cd1691cd567695be60881992134269cb09b49169` |

## Findings

- Deferred-error AST nodes retain earlier variable reads, array lookup/index
  errors, arithmetic errors and supplied string values. Normalization releases
  completed values only when the later syntax failure has no possible result.
  Array-index error nodes remain within their lookup context.
- DATA pending records are enabled only for trapped DATA expression states
  containing deferred syntax errors. They own the completed left operand
  while a right operand executes, including a failure earlier than the eventual
  syntax error. A successful right operand transfers ownership exactly once.
- Type and string-length checks release both arguments before a caught failure;
  successful string concatenation/comparison transfers to the existing runtime.
  Numeric failures after transfer have no owned string argument.
- The `CB_HAS_STRUCTS` guards retain the same members and disposal operations
  when structures are present, while allowing scalar pending ownership without
  undefined structure types. Error-checkpoint cleanup runs before the C frames
  are abandoned.
- Source cursor checks cover DATA record errors, later successful READ recovery,
  nested functions, and a structure-parameter call. Existing indirection,
  continuation and whole-array refusals remain explicit.

## Independent execution

`review.mjs` and `review.json` preserve 13 additional adversarial sources and
all outputs: 26 native/WASM reference runs plus 26 compiled C executions under
ASan/UBSan, in native and binary64 profiles. All four routes agree for every
source. These cover nested owned array strings, earlier undefined lookups,
earlier arithmetic/type/subscript failures, successful recovery READ, and a
DATA failure during a later argument to a structure-parameter call.

The same report records 24 generation checks (six programs, two profiles,
with/without debugging). After factoring out the explicitly changed shared
runtime text, non-DATA generated C and source maps are unchanged from
`327213a483cbf32cc7450bca300b26ceae20a1de`.

`ownership-review.mjs` / `ownership-review.json` preserve 24 additional
sanitized generated executions, comparing one versus 25 caught attempts under
both baseline and candidate compilers, in both numeric profiles:

| Context | Baseline live allocations | Candidate live allocations |
| --- | --- | --- |
| Scalar-only nested DATA error | 5 / 5 | 5 / 5 |
| Whole-structure-array staged call, deferred DATA error inside array index | 11 / 11 | 11 / 11 |
| Scalar-structure call with a failing later function argument | 10 / 58 | 10 / 58 |

The last row is a preserved pre-existing gap, not a new DATA regression.
`PROCtake(s{},FNread)` saves two formal bindings and retains its scalar
structure argument before the later function, but this call shape does not
select the existing whole-structure-array staging mechanism. Its saved records
accumulate identically in baseline and candidate. The original source and
initial failed allocation assertion remain in `ownership.mjs`, `ownership.log`
and the complete comparative report. No production fix is claimed for this
older scalar-structure call path.

ASan runs use the repository's existing `detect_leaks=0` convention; live
allocation counters independently test the specified caught-error paths.
These checks do not replace the required full-strength hosted gate.

## Remaining parser boundaries

The DATA lane's preserved broader probes still show existing gaps for raw
`.` (reference reads zero), incomplete `1E` / `1E+` (reference reads one), and
missing array closing parentheses (an earlier undefined lookup can still be
masked by the old generic DATA fallback). Empty whole-array DATA `missing()`
remains explicitly refused. This review does not claim complete numeric DATA
or call-staging parity.

## Reproduction material

Keep these scripts, JSON reports and logs with the qualification record.
The `baseline/` checkout and `generated/` C/binaries are reproducible scratch
material; their source identities and compiler inputs are captured above.
