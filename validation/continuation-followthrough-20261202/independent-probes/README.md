# Independent continuation/error-identity audit

Read-only audit of CrispBASIC candidate `bec83d63090b60c7fcab1f57d5997c3a336fcbd5`.
No repository source or refs were edited. Only own compiler sources and live
native/WASM interpreter sessions were used; interpreter implementation was not
read.

## Priority finding: ARMv7 qualification anchors

The four hosted failures involve assignment of the finite real value `1E100`
to a `%` scalar/array slot. Existing production `CB_NATIVE_ARMV7` semantics
convert the real magnitude to a saturating unsigned 64-bit value and reinterpret
its sign, so positive `1E100` becomes signed `-1`, not error 20. This behavior
already has explicit independent regression anchors in
`tests/compiler-numeric-errors.mjs` and platform plumbing in
`tests/compiler-regressions.test.mjs`.

The native AArch64 expression conversion saturates to signed `INT64_MAX`, so
its subsequent `%` assignment still raises error 20. Native x64 and explicit
binary64 use checked conversion and also raise error 20. Storage format alone
must not select the expected result.

The 24 executions in `arm-assignment-results.json` confirm the unchanged
four original sources and four additional sentinel companions across native
x64, binary64 and a host diagnostic with existing ARMv7 profile macros.
The host diagnostic is not actual ARM CPU qualification. The originals produce
no output on ARMv7 semantics. The sentinel companions print, respectively:
`-1`, `-1`, `-1,2`, `1,-1`. The other profiles retain the fixed error-20 outputs
and expected BASIC lines. Every generated execution exited zero without stderr.

Recommended scoped correction: retain every original source and default
error-20 anchor; add the explicit ARMv7-native fixed output for these four
records, wire native target identity into the ON ERROR test registration as
already done for numeric-error tests, and keep byte-for-byte reference/compiled
comparison. Add sentinel companions with explicit per-profile value anchors.
No production change is warranted by these observations. Real ARM execution
must confirm the same results.

## Secondary audit: five remaining identity classes

`results.json` contains 44 independent probes, each run against live pinned
native and WASM references plus both generated profiles (176 route executions).
The nine preserved original sources come from
`origin/evidence/continuation-error-lines-20261202`, file
`validation/continuation-error-lines-20261202/independent-review/fixtures.mjs`.
They are retained byte-for-byte in `original-fixtures.mjs`; each executed source
has a SHA-256 in the results.

Confirmed reference identities:

| Class | ERR | REPORT$ | Original ERL |
| --- | ---: | --- | ---: |
| SQR negative argument/closing continuation | 21 | Negative root | 70 |
| SQR complete before continuation | 21 | Negative root | 20 |
| Negative continued DIM bound | 10 | Bad DIM statement | 70 |
| Array initializer overflow, comma before/after continuation | 16 | Syntax error | 20 / 70 |
| Invalid DIM query axis | 15 | Bad subscript | 70 |
| Numeric DATA SQR(-1) | 26 | No such variable | 200 |

Narrow future implementation guidance:

- Test `x < 0` before `sqrt` and map its dedicated failure to 21, without
  treating all non-finite numeric results as negative roots. Negative zero must
  remain accepted, including its profile-specific printed sign.
- Map negative array bounds to error 10 while preserving per-bound conversion
  and early-failure order. First negative bound prevents later FN effects;
  earlier valid bounds preserve their FN effects.
- Map initializer capacity overflow to 16. In-capacity values are committed
  before the capacity failure; extra expressions are not evaluated. Type/range
  errors within capacity occur before capacity error.
- Map invalid DIM axis to 15 after the existing integer conversion. Axis values
  wrap through low 32 bits; for example 4294967297 is axis 1, not invalid.
- DATA SQR(-1) is correctly parsed as an un-tokenized array spelling, not a
  builtin call. The defect is array read identity. A never-defined array read
  returns 26, whereas array write to an undefined array returns 14, and a
  declared LOCAL null array read also returns 14. Do not blanket-remap
  `cb_array_snapshot` or `array not dimensioned`. An unknown array must fail
  before its bad-index expression runs. Known DATA array reads and their
  subscript errors already behave correctly.

Additional preexisting discrepancies exposed and preserved: string-valued DIM
bounds/axes return 255 instead of 6; changed-shape re-DIM returns 14 instead of
10; empty/invalid numeric DATA returns 255 instead of 16. These are separate
from the five original follow-ups and should not be hidden by partial probes.

The string-array capacity-overflow probe that prints the partially committed
string inside the handler produces unstable garbage in both references.
Its source/results are preserved, but no exact string-state parity claim is
safe from this observation. Do not imitate unstable memory bytes or replace
that observation with a reduced passing fixture.
