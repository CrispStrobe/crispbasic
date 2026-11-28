# Compiler output audit

Baseline: `15693cec5c790ee1b60370c19a817ddebc324536`.
Compiler corrections: `ce983952a531ecff411447ddde987e2d237330cb`.

## Confirmed independent mismatches

The baseline generated and executed C differed from actual BBCSDL WASM in
these accepted output forms:

- `WIDTH 5` was ignored; `"12345678"` printed without BBCSDL's wrap.
- Raw VDU/graphics bytes incorrectly advanced or reset the column used by
  subsequent PRINT comma alignment.
- GCOL emitted its command prefix before argument functions printed output.
- MODE, GCOL and PLOT emitted partial command bytes before a type error in
  an argument; BBCSDL emitted no command bytes on these failures.
- GCOL silently discarded a third argument, and empty VDU became a no-op,
  although BBCSDL reported syntax errors.
- A trailing PRINT comma suppressed the final newline.
- PRINT hexadecimal mode applied only to one value and rejected string
  items; BBCSDL retains the mode across adjacent expressions and apostrophe
  newlines, permits strings, and permits a lone hexadecimal marker.
- PRINT comma padding did not stop when WIDTH caused a line wrap.

COUNT and WIDTH queries are now supported so their state can be compared
directly as well as through byte output.

## Syntax retained after probing

BBCSDL accepts VDU expressions without commas and accepts trailing commas.
The audit initially identified these as requiring investigation; the real
reference accepted both. They remain accepted. A semicolon emits a word
in low-byte-first order, and a vertical bar appends nine zero bytes.

PRINT control bytes below 32 (other than carriage return) do not advance the
pinned BBCSDL implementation's count. This implementation-specific behavior
is retained even though older BBC BASIC manuals describe a broader count.

## Validation and boundaries

The first 23-case local WASM probe batch exposed the WIDTH/VDU/GCOL issues.
A rerun after the first correction matched the 20 accepted/runtime-error
cases; its other three cases were intentional compile-time refusals of
source that the interpreter rejects at runtime. Six additional PRINT/width
probes then exposed the remaining problems and supplied the exact expected
byte strings used in the regression fixtures.

The final dedicated test entrypoints are:

- `tests/compiler-output.test.mjs`: native BBCSDL versus independently generated C.
- `tests/compiler-output-wasm.test.mjs`: actual binary64 BBCSDL WASM versus independently generated C.

Each registers 21 successful byte comparisons, six runtime-failure output
prefix/source-line checks, and three invalid-source refusal checks on all
three compiler targets. Test logs and hosted workflow results, when recorded,
determine final qualification; adding tests alone is not a passing result.

No file-I/O or continuation implementation from the unmerged remediation
branch has been imported. Existing DATA, formatting-control, storage and
numeric-profile corrections remain. Native file operations and unsupported
graphics-dependent WIDTH(string$) still receive explicit compiler diagnostics.
Raw VDU support does not provide a graphical renderer or physical board proof.
