# Deferred numeric DATA syntax errors — 2026-12-03

## Component identity and integration

Base: `327213a483cbf32cc7450bca300b26ceae20a1de` (actual merged #66).
Final local component: `3400a93` on `fix/data-syntax-errors-20261203`.
The exact full commit, tree and source/oracle digests are recorded in
`component-identity.json`. Publication mappings and the eventual combined
candidate remain the parent integration's responsibility.

This component uses the exact runtime mappings from `ba67482` (locally
cherry-picked as `d1b48bd`) and adds these coherent checkpoints:

1. `12f85b6`: DATA-only deferred syntax-error AST, source/evaluation ordering.
2. `616682d`: original-source anchors and sanitizer/allocation regressions.
3. `2774c08`: repair the new ownership fixture's demonstrated leak; also add
   `indexStartLine` on primary variable AST nodes for the concurrent root
   write-cursor correction. Root owns use of that coordinate.
4. `a2ab146`: type-error precedence and ownership companions.
5. `3400a93`: compose DATA cleanup with existing structure-array call staging.

Only `src/compiler/index.mjs`, narrow `CB_HAS_STRUCTS` guards in the existing
pending-argument union/cleanup, and the two new DATA test files are owned here.
The parent registers the fixture table in native/WASM parity, portable Windows
execution and the compiler core suite. No release, downstream repin, interpreter
source change or toolchain lock change is part of this component.

## Resulting behavior

A malformed primary inside numeric DATA remains a deferred error node until a
READ executes it. Grouped missing closing parentheses retain their distinct
`27 / Missing )` identity. Earlier scalar/array lookups, arithmetic and type
failures keep their observable order. Invalid separators still fail on the next
READ at the DATA record. String READ keeps treating the same fields as text;
successful numeric READ restores its caller's source record.

A successful prefix of a guaranteed-to-fail expression has its result released
before the later syntax failure. Runtime failures inside that prefix require
additional ownership staging. The existing pending-argument chain now accepts
scalar-only use without struct definitions: its structure union members and
release cases are guarded by `CB_HAS_STRUCTS`. DATA generation registers a left
operand only while its right operand is being evaluated, and transfers the
arguments before the consuming runtime operation. Type and string-length
failures release owned operands before throwing. Ordinary non-DATA expression
generation does not enable this staging.

## Original failure preservation

The exact `data-empty` and `data-invalid` sources from evidence commit
`6d058907436865b15b64f4d1c2dae4341eb963ff`,
`validation/continuation-followthrough-20261202/independent-probes/results.json`,
are retained verbatim as the first two fixtures. Their source digests and
identity proof are in `original-preservation.json`.

The initial allocation regression for `s$+("x"+missing+)` reported **3 live
allocations after one iteration and 27 after 25** in both profiles. Its original
source, iteration comparison and failure are retained unchanged in the core
suite and `core-initial-failure.log`. The repair passes that same test. Additional
companions cover mixed string/numeric type failures, unary errors, nested
pending values, and DATA failure during a later FN actual after a structure
array has already been retained. The final global array text remains intact.

## Observed qualification

- **50 fixed programs** have independently observed full `ERR/ERL/REPORT$` and
  output anchors on the pinned native and WASM interpreters and both compiled
  numeric profiles. Sources/results are in `candidate.json`,
  `extra-ownership-candidate.json`, and `combined-candidate.json`. These
  observations span the recorded implementation checkpoints; they are not
  relabelled as a single hosted final-head run.
- The complete 48-anchor core revision at `a2ab146` passed **6 tests**, with no
  skips (`core-final-expanded.log`): 96 ASan/UBSan anchor executions and 36
  repeated-allocation executions, plus explicit target/refusal checks.
- The two final structure-call fixtures match both references and both compiled
  profiles (`combined-candidate.json`). The expanded ownership checks pass on
  both numeric profiles (`composed-ownership.log`), including four additional
  ASan/UBSan repeated-allocation executions for the composed call/data chain.
- The final all-34-target boundary test passes (`target-boundaries-final.log`).
  Its first attempt correctly exposed a new assertion's wrong assumed compact
  source line: the string companion is refused at line 2 during unchanged
  compact name discovery, before ON ERROR's statement traversal. The exact
  source and compact refusal remain unchanged; only that new companion's
  expected line was corrected. Both original fixtures retain their line-1
  `target-profile` assertion. The failed attempt is retained.
- The unchanged native/WASM DATA suites pass **131 tests with zero skips**
  (`existing-data-suites.log`). The prior composed DATA error+syntax core also
  passed **11/11** (`core-final.log`). Counts overlap.

The final combined parent candidate must run the full registered 50-fixture
suite and complete current-head/current-base hosted gate. These local runs
execute generated C using native and binary64 arithmetic against interpreter
oracles; they do not establish fresh generated-WASM artifact or board execution.
Address/undefined sanitizers and independent allocation counts retain the
repository's existing local LeakSanitizer boundary; no gate or limit is relaxed.

## Preserved remaining DATA boundaries

The initial 38-program audit preserves six older discrepancies/refusals in its
baseline/candidate receipts: bare `.` interpreted as zero, incomplete exponents
`1E` / `1E+`, unclosed array operands `missing(0` / `missing(1/0`, and the explicit
whole-array numeric DATA refusal for `missing()`. Some generic fallback errors
in these unqualified forms now have standard syntax spelling but remain
incorrect relative to the references. No complete DATA grammar/error-parity
claim is made. Numeric/quoted continuation and indirection refusals remain.
