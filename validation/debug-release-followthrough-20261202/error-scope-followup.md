# Follow-up: repeated structure DIM resets values in generated C

This is a preexisting semantic mismatch, independent of the MinGW repair and
the error-scope snapshot correction at `9dbc8d21c4b33e1d2f16c8e94d68057e2428ce71`.
The reproduction contains no error trapping. The new snapshot helper is absent
from its preprocessed runtime.

## Reproducible program

```basic
DIM a{text$}:a.text$="global"
PROCp:PROCp
PRINT "after:";a.text$
END
DEF PROCp
PRIVATE a{}
DIM a{text$}
a.text$+="x"
PRINT a.text$
ENDPROC
```

Both pinned native and WASM BBCSDL completed with exact bytes
`x\r\nxx\r\nafter:global\r\n`. Generated C with both `native-bbcsdl` and
`binary64` completed with `x\r\nx\r\nafter:global\r\n`.

The smaller global case is `DIM a{text$}:a.text$="value"`, followed by
`DIM a{text$}` and `PRINT a.text$`. Both reference interpreters preserve
`value\r\n`; the generator currently builds and binds a fresh structure.
The same reference behavior was observed with a LOCAL structure inside a PROC.

Raw observations and the complete original program are preserved in
`private-struct-repeat-dim.json`; generated source and executable receipts use
the same prefix, with `-binary64` for the binary64 variant.

## Relevant implementation and follow-up scope

`src/compiler/index.mjs` handles scalar structure DIM in the `dim` statement
case by calling `emitStructBuild`, `cb_struct_bind`, and `cb_struct_release`
unconditionally. This loses the existing contents on every repeated DIM.

Characterize repeated DIM with unchanged and changed layouts, prototypes,
member dimensions, and side-effecting bound expressions against both pinned
references before changing construction or admission rules. Keep this separate
from error handling: a broad change to `cb_struct_bind` would also affect
parameter binding and PRIVATE entry.

The error-scope regression for PRIVATE structures dimensions once explicitly,
then verifies that discarded PRIVATE control records keep the declaration
reentrant and that the heap-backed structure remains owned. The original
nested LOCAL string/array error fixture remains byte-for-byte unchanged and
now expects the scalar bytes independently observed on both references.

## Explicit error-scope boundary

The snapshot fix keeps current generated heap handles owned while discarding
old saved bindings. It does not qualify reads of an abandoned BBCSDL LOCAL
array or structure allocation: those allocations live on the interpreter's
stack and the manual describes access after an error discards that stack as
invalid. Qualified post-error reference cases use global/PRIVATE heap objects
or LOCAL objects allocated before the handler checkpoint, and the original
nested allocation fixture observes only its scalar binding after the jump.

Primary documentation:

- https://www.bbcbasic.co.uk/bbcwin/manual/bbcwin2.html (shared Windows/SDL error handling, LOCAL placement, and PRIVATE reentrancy)
- https://bbcbasic.co.uk/bbcsdl/manual/bbcsdli.html (precautions for LOCAL arrays)

# Follow-up: duplicate PRIVATE strings have a preexisting entry-binding mismatch

## No-handler baseline

```basic
s$="old"
PROCp
PRINT "after:";s$
END
DEF PROCp
PRIVATE s$,s$
s$+="x"
PRINT "body:";s$
ENDPROC
```

Both pinned native and WASM BBCSDL return error 31, `Incorrect arguments`, at
physical/basic line 6, with empty output. Both generated profiles at the
pre-scope commit `82c1aaaa6aa6f1d3113369614bb6bf791fa7d987` and the corrected
scope/RESTORE commit `66f91b6a3846c623aa83a22cb5458b46a8cf888a` instead complete
with `body:x\r\nafter:old\r\n`. This source has no ON ERROR, and neither the
new discard helper nor the RESTORE guard executes. The six-route observations
are preserved in `duplicate-private-baseline.json`, with generated C and
executables named by revision and numeric profile.

The original independently discovered caught-error fixture remains preserved
verbatim in `independent-error-scope-adversarial.json`:

```basic
s$="old"
PROCp:PROCp
PRINT s$
END
DEF PROCp
ON ERROR LOCAL ENDPROC
PRIVATE s$,s$
s$+="x"
ERROR 99,"fail"
ENDPROC
```

Both references produce `x\r\n`; corrected generated code produces `xx\r\n`.
The first reference invocation raises error 31 from PRIVATE itself, before
the body, while marking the site active. The second invocation skips the
active declaration and appends x once. This explains the discrepancy without
changing the error-discard rule.

## Required characterization before a separate fix

Do not reject all duplicate string names. Both interpreters accept the same
PRIVATE statement when its caller string is undefined or empty. It is also
accepted when the cached PRIVATE value is nonempty but the caller string is
empty. Numeric and whole-array duplicates are accepted.

Partial state follows reverse entry order. With initial nonempty s$ and t$,
`PRIVATE s$,t$,t$` raises 31 after t$ becomes empty while s$ remains unchanged;
`PRIVATE s$,t$,s$` leaves both empty. The observed empty partial values occur
before private cached values are installed, even when the cache is nonempty.
An unconditional check in the final reverse copyback loop would therefore
misstate both valid admission and partial bindings. A separate repair should
characterize and implement PRIVATE's entry staging, and keep normal return,
recursion, duplicate numeric/array and allocation regressions intact.

Detailed dual-oracle receipts:

- `duplicate-private-probe.json`
- `duplicate-private-entry-errors.json`
- `duplicate-private-string-initial-values.json`
- `duplicate-private-string-cache.json`

No duplicate-PRIVATE behavior was changed in the error-scope branch. Its final
implementation remains frozen at `66f91b6a3846c623aa83a22cb5458b46a8cf888a`.
