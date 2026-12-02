# Independent error-identity implementation review

## Result and reviewed identity

No new blocker found in the composed implementation at
`50fe8fd44f37fb8889d69e85ee22c579bb407693`, including the working-tree package
registration of `compiler-data-error-core.test.mjs`.

Reviewed compiler source SHA-256 values:

| Source | SHA-256 |
| --- | --- |
| `src/compiler/index.mjs` | `5f76e85b14a91b5f79e1cf3446ad2ab02ef040772c3d547eee45bd1f0eff2da8` |
| `src/compiler/runtime.mjs` | `07b737bd8a002d33fbe0029a44e3118963dc4e85e8ad876585e7e7013f42ee2a` |

The saved independent probe report confirms these hashes match the final
composed source files. The unchanged comparison implementation is the previous
`1f1702e0` candidate, whose source tree equals actual main `c4a9d6ae`.

## Code and test findings

- SQR now tests negativity before square root and leaves negative zero accepted.
  Successful values retain the same numeric normalization path. Rejected owned
  strings are released before the caught type error jumps; numeric failures own
  no string allocation. Existing undefined/earlier argument errors remain earlier.
- Negative DIM bounds change the dedicated error identity without moving bound
  conversion, later expression evaluation, or allocation. Other unqualified DIM
  failures are not blanket-remapped.
- Invalid DIM query axes retain expression-integer conversion and low-32-bit
  behavior; only the dedicated error mapping changes.
- Initializer capacity maps to syntax error after in-capacity commits. The
  array-expression route releases its retained destination before the failure
  jumps, matching the existing success cleanup after the already-freed staging
  buffer. The added allocation-plateau test covers repeated abandoned frames.
- Ordinary/DATA scalar array reads distinguish never-seen names from present
  null names before indexes execute. Declaration/write paths establish null
  identity before later failures. Slice targets retain lookup semantics. LOCAL
  restoration marks the name independently of shared-reference compilation;
  the preexisting formal/PRIVATE captures and RETURN ownership paths remain
  intact. The refactored `pointer` options preserve the retained-owner callback.
- The nine targeted original full ERR/ERL/REPORT$ sources are preserved
  byte-for-byte, and existing ERL-only fixtures remain unchanged. No original
  expectation, refusal, test registration, sanitizer requirement, or source
  budget was removed or relaxed. Native parity selects signed-zero expectations
  using native target identity, covering emulated ARM under x64 Node.
- These are original compiler changes. No interpreter implementation was read
  for this review; native/WASM interpreters were used only as live oracles.

## Additional adversarial lifecycle execution

`review-probes.mjs` exercises 19 independent sources against native and WASM
references and both generated profiles. `review-baseline.mjs` replays exactly
those sources with the unchanged compiler. Exact source, output, status and
diagnostic records are in `review-probes-with-baseline.json`; generated C is
retained under `generated/` as transient reproduction material.

There are 38 oracle executions, 36 candidate executions, 36 baseline executions,
and two candidate plus two baseline compile refusals. The single refused source
uses an array element as a FOR control variable; this remains outside the
compiler's explicit scalar-only contract and is not counted as a parity pass.

Nine accepted sources fully match both references in both generated profiles.
The other nine retain existing first-error identity discrepancies, listed below.
Every accepted source's subsequent numeric DATA lookup now has the reference
identity. No observation that matched the baseline becomes mismatched.

| Preserved residual case | Reference first error | Compiled first error before and after |
| --- | --- | --- |
| Missing first SWAP element | 5, Missing , | 14, Bad use of array |
| Missing second SWAP element | 26, No such variable | 14, Bad use of array |
| Missing first whole-array SWAP operand | 5, Missing , | 26, No such variable |
| DIM of never-defined array, rank query | 26, No such variable | 14, Bad use of array |
| DIM of never-defined array, axis query | 26, No such variable | 14, Bad use of array |
| SUM of never-defined array | 27, Missing ) | 14, Bad use of array |
| MOD of never-defined array | 27, Missing ) | 14, Bad use of array |
| Never-defined whole-array assignment RHS | 26, No such variable | 14, Bad use of array |
| Never-defined dot-product left operand | 26, No such variable | 14, Bad use of array |

These are preserved follow-up evidence, not reasons to claim all array-error
identities are now qualified. They should remain explicit in Priority 14.
The five targeted classes are a bounded correction; complete current-head/base
hosted execution remains required before integration.
