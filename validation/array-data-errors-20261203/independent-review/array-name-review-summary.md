# Independent array-name and continuation oracle review

## Scope and identity

Read-only review of the next compiler-emission lane after qualified supplier
`327213a483cbf32cc7450bca300b26ceae20a1de`. No interpreter implementation was
read. The pinned native and WASM backends were used as executable oracles.
Only files outside the repository checkout were created.

`array-name-native-confirmed.json` contains 149 full programs and both oracle
results. All 19 original programs from the #66 independent review are retained
byte-for-byte, as checked by `array-name-review-verification.json`. The remaining
sources vary lexical wrappers, argument effects, LOCAL/PRIVATE/formal return,
and source continuations. 145 programs complete with identical output on both
references. Four right-null-dot programs fault in the native reference and are
preserved as unqualified residual evidence, never as successful comparisons.

The earlier `initial` and `fixed` WASM-only exploratory files retain history.
The initial exploratory LOCAL/PRIVATE helper accidentally declared empty
parentheses while invoking a no-parentheses procedure; the final native-confirmed
sources correct that harness error. Array scalar function operands in the final
sources use the required explicit expression parentheses. Only the final
native-confirmed record supports the findings below.

## Findings for missing names

| Form | Error on both references |
| --- | --- |
| `SWAP a(0),b` or `SWAP a(),b()` with unknown first array | 5, Missing comma |
| Corresponding unknown second array | 26, No such variable |
| DIM rank/axis query of unknown array | 26, No such variable |
| Bare `SUM a()` / `SUM LEN a$()` | 6, Type mismatch |
| Bare `MOD a()` | 26, No such variable |
| Parenthesized SUM / SUM LEN / MOD, including nested wrappers | 27, Missing closing parenthesis |
| Whole-array expression RHS or either dot operand | 26, No such variable |

The reduction AST therefore needs to retain whether a wrapper parenthesis was
present. Missing-name guards must not create symbols. Every full probe checks
later DATA access to the same spelling: it remains error 26. Guards also run
before index or DIM-axis function effects. Earlier scalar array-expression
operations, however, must run before a later missing operand fails.

Unknown reads fail on the operand-name record. A continuation inside the
subscript or before an inner/outer closing parenthesis does not advance this
early error. Moving the operand name to a later record does advance it.

## Present-null and source-cursor distinctions

Ordinary null element accesses, DIM queries and reductions retain error 14
after LOCAL, PRIVATE and formal return. Their DATA follow-up also reports 14,
confirming name existence. These should not be classified as unknown names.

An undefined write creates the null name and fails before evaluating its first
index, but after moving to that index's source record. A continued first index
therefore reports record 70; a continuation only before the closing parenthesis
or RHS reports record 20. Null element reads and SWAP element operands likewise
use the first index record. Null DIM queries use the inner whole-array close;
null reductions use the complete reduction wrapper close.

One separate parsing corner remains: a continuation between SWAP and its first
present-null element operand gives error 5 on the later record. The ordinary
same-line form gives error 14. Do not silently call that broader syntax parity
complete based on a missing-name guard alone.

## Preserved residuals

`array-name-extra.json` adds eight native/WASM sources after a caught invalid
DIM creates a null binding. Whole-array SWAP with a null operand succeeds in
both operand positions, while the preexisting compiler helper rejects missing
dimensions. This is separate from element SWAP and should remain explicit if
not implemented in the present lane.

Left-null dot operands give syntax error 16 in both references. Right-null dot
operands cause a native SIGSEGV while WASM gives error 6, in both rank-one and
rank-two examples. There are four such native failures in the 149-source run
and two in the eight-source extra run. They are not fixed-byte parity anchors.

## Repeated-error ownership

`array-name-ownership-baseline.json` executes six full programs in both numeric
profiles, comparing one and 25 caught errors under ASan/UBSan and independent
live-allocation counters. LeakSanitizer is disabled for these ownership probes;
allocation plateau is measured independently.

| Fixture | Live allocations after 1 / 25 errors, both profiles |
| --- | --- |
| Missing copy RHS | 4 / 76 |
| Numeric staging before missing RHS | 4 / 76 |
| String staging before missing RHS | 5 / 101 |
| Additional owned string before missing RHS | 9 / 201 |
| Missing left dot operand | 4 / 76 |
| Missing right dot operand | 4 / 76 |

Every baseline executable terminates successfully with `done` and no address or
undefined-behavior diagnostic. The counters demonstrate retained destination
references and staging-buffer/value ownership. A new missing-operand guard must
release every staged value, free the buffer and release the retained destination
before transferring to a BASIC handler. It must not commit staged values or
move later-operand checks before earlier expression effects.

The existing pending-structure-call union mentions structure types
unconditionally. Enabling that machinery for structure-free array-only programs
requires care; a narrowly scoped guard cleanup can avoid that unrelated change.

## Reproduction

Run the oracle and compiled comparison from the repository root:

```sh
node ../intake-review/array-name-review.mjs compare candidate
node ../intake-review/array-name-ownership.mjs candidate
```

The scripts write full sources/results and generated C outside the checkout.
The ownership baseline imports an isolated `git archive` of the exact supplier
source. Candidate runs import the current checkout; source hashes are retained.
These are independent probes, not a substitute for repository or hosted gates.
