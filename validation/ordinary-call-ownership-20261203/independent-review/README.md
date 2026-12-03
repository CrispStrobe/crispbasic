# Independent ordinary-call and RETURN ownership review

## Source identities and scope

The baseline is CrispBASIC PR #70, commit
`47be323222056a31318ad55e1043de703ad9e3d0`.
The entry-only implementation was reviewed at local commit
`67ce9034509a02958480d6ccb5d7b3af1b4b3292`; its remote publication is the
same-tree commit `abc8981f7b882ae34575964c3eb48df6b9a76ec7`.

The final reviewed compiler source has SHA-256
`262e1c40026cd08ed57cfb9063f4b181461f2fb494e49e906940d9d8a7cf0a76`.
`copyback-final.patch` records that source relative to the entry checkpoint.
It generalizes the existing pending-call owner and separately protects
RETURN copyback values and a function result while copyback can fail. The
callee's handlers expire before copyback while its call frame remains linked
for scope cleanup on an outer error. Function result evaluation still runs
under the callee's handlers.

No interpreter parser/evaluator implementation was inspected. The reused
native and WASM references were run as behavioral oracles. Their binary/module
hashes match the build receipts, and all ten local WASM build-input hashes
match this baseline (`reference-identities.json`). These were reused reference
builds, not newly built interpreters.

## Independent results

The original `ordinary-scalar-argument-residual.bas` is preserved byte for byte.
Both references print `done\r\n`. Baseline live allocations grow from 4 after
one caught failure to 76 after 25 in both generated profiles. The entry repair
retains 1 in both runs. The remaining allocation is retained runtime state,
not an abandoned argument or parameter snapshot.

`baseline-results.json` and `entry-67ce903-results.json` preserve 18 independent
sources, including 17 accepted programs and one unchanged explicit duplicate
scalar-parameter refusal. The accepted sources all preserve native/WASM output
under GCC ASan/UBSan. There are 52 generated execution results per revision;
the two duplicate-formal compilation refusals are separate observations.

Additional entry checks cover early scalar/array type rejection, already-bound
reverse parameters, mutations of saved formals, zero-argument and parameterized
nested handlers, rethrow, recursion, RETURN array-element ownership, and normal
crossed copyback. Repeated allocation counts become constant in every focused
entry-ownership case. The nested rethrow case changes from 8/176 to 2/2; retained
string-array arguments change from 6/126 to 1/1.

The entry review exposed a separate RETURN-exit leak. The unchanged
`return-copyback-failure-residual.bas` retains 2/26 allocations on the entry
checkpoint, and 2/2 with the final repair. Whole-array copyback, abandoned FN$
results, partial reverse copyback and nested outer pending arguments also
retain constant ownership after the final repair.

`copyback-final-results.json` and `copyback-final-summary.json` contain 16
sources and 44 sanitized generated executions in both profiles. Every result
matches its pinned native/WASM output, and all repeated allocation probes are
constant. This includes the separately discovered handler-lifetime mismatch:
copyback errors now reach the caller's handler, while errors during function
result evaluation remain catchable by the callee's LOCAL handler. Exact source,
current-formal, partial-caller-write and restored-body-LOCAL observations are
preserved in `copyback-handler-state-oracles.json` and
`return-expression-oracles.json`.

### Portable companions

Native ARMv7 has separately documented behavior for storing `1E100` into `%`.
The original sources remain unchanged here. Thirteen additional companions
replace only that value with the exactly representable integer `4294967296`,
following the established portable entry-overflow convention.
`portable-copyback-oracles.json` includes each source and expected output,
independently observed in both references (26 reference executions).
`portable-final-results.json` contains 38 sanitized generated executions;
all output and repeated-allocation checks pass. These local runs are x64;
actual ARMv7 and other platform execution remain part of hosted qualification.

### Preserved boundaries

Eight representative programs across all 34 declared targets have identical
generated C/metadata or identical explicit refusals before and after the
repair (`final-nontrapping-identity.json`, 272 comparisons). These cover
nontrapping scalar, array, structure and RETURN calls, plus a zero-argument
trapping-only procedure.

The general expression-temporary leak is still open. In
`inside-argument-expression-residual.bas`, a completed concatenation operand
is abandoned when a function inside the same argument fails. Entry snapshot
cleanup reduces baseline 3/51 allocations to 2/26, but does not close that
separate gap. Its generated C is byte-identical between the entry and final
repairs (`residual-final-identity.json`), so the remaining limitation is
explicit. The intentionally retained duplicate-formal source is a refusal
boundary, not a successful parity anchor.

## Reproduction and limits

The `.mjs` harnesses record their compiler/reference locations explicitly and
can be pointed at another checkout using their positional repository and label
arguments. `review.mjs` runs entry probes; `copyback-final-review.mjs` runs the
original copyback/handler probes; `portable-copyback-review.mjs` runs their
portable companions. The corresponding oracle scripts preserve the independent
reference observations. `nontrapping-identity.mjs` compares source emission.

Generated programs use GCC C99, `-O1`, `-fsanitize=address,undefined`, and
`-fno-sanitize-recover=all`, with unchanged five-second execution limits.
`ASAN_OPTIONS=detect_leaks=0` is used for these local address/undefined checks;
independent allocation counters measure actual retained ownership. These
results do not replace the required hosted LeakSanitizer or platform gates.

The top-level manifest covers scripts, original BASIC sources, result JSON,
logs, review text and patches. Generated C/executables are reproducible scratch
outputs and are intentionally excluded from the durable evidence package.
The intermediate `copyback-working` records/patch describe source SHA-256
`a3cc0fa5fdae44bdf1d941beed8b5510ce8c3b1836e413459ec1f515db1c9fa8`, before
the handler-lifetime correction, and remain historical observations.
