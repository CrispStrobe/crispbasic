# `%%` on binary64 routes (inventory W8) and restored formals/LOCALs, 2026-12-04

Branch `work/ide-int64-20261204`, based on `work/ide-integrate-20261204`.
Reference: BBCSDL `6c302988ee2a08c5f9a65fa3eb8e76bcacc6079f`, the WASM
interpreter (`createWasmSession`, Emscripten 3.1.64) and the native console
interpreter (`createNativeSession`, macOS arm64 build). As COMPILER.md's
numeric-profile table says, the `binary64` profile is qualified against the
WASM interpreter, and `native-bbcsdl` against the native interpreter on the
same host.

## 1. `%%` on the binary64 routes

### Reference contract

The WASM build is compiled with `__EMSCRIPTEN__`, so `bin/wasm/BBC.h` gives
the same `VAR` variant as the ARM builds: a `double f` overlaid with
`{long long n; short t}`. Integer values (including all `%%` storage) are a
tagged int64, and reals are binary64. The probes below were run in both
references:

- **Storage**: `%%` scalars, arrays, structure members (named and
  digit-leading `0%%`), member arrays, structure arrays, parameters, `LOCAL`,
  `PRIVATE`, `RETURN` and `FOR` controls all hold an exact int64.
- **Arithmetic**: `+ - *` stay exact until they overflow 64 bits, then they
  promote to a binary64 real (`a%%+1` is 9223372036854775808, `a%%*2` is
  18446744073709551616). `DIV`, `MOD`, shifts, `AND/OR/EOR/NOT` use the
  int64 operands. `/`, `^`, `SQR` are real.
- **Conversions**: assigning a real truncates toward zero. Under WASM a
  value outside the int64 range raises error 20 (`Number too big`); this
  applies to assignment, compound assignment, `READ`, `VAL`, parameters,
  members, array operations and the `FOR` step past 2^63-1. The native
  AArch64 interpreter saturates instead, which is why those fixtures are
  binary64-only. Real `d=x%%` keeps the int64 exactly in an unsuffixed
  variable; `d#=x%%` rounds to binary64. Narrowing to `%` is the checked
  32-bit conversion (error 20).
- **PRINT/STR$**: formatted through `@%` like every number: with the default
  `@%` a value beyond nine digits prints as `9.22337204E18`; `@%=&1414`
  prints all 19 digits. `~` on a value outside 32 bits is error 20.

### Implementation

The compiled runtime already stored `%%` (kind 4) as a tagged int64 in every
profile, and the binary64 profile already used the WASM checked conversion
(no `CB_NATIVE_AARCH64` saturation). Every probe matched once the refusal was
lifted, so the change is a route decision:

- `src/compiler/index.mjs`: `wideIntegerRefusalFor(target, profile)` admits
  `%%` variables and numeric `%%` members on binary64 for `native`,
  `wasm32-wasi` and `wasm32-brickwright`. Other binary64 routes (Pico, Uno and
  the remaining board/SDK targets) keep a `target-precision` refusal, now
  worded `64-bit integer variables are not yet qualified on the <target>
  binary64 route`. They have not been qualified on their toolchains (notably
  the AVR binary64 formatter path).

## 2. Formals and LOCALs that did not exist before the call

### Reference contract (both references agree)

- A scalar formal parameter (numeric, `%`, `%%`, `&`, `#`, `$`) is created
  before its actual is evaluated: `PROCp(x)` with an undefined `x` passes 0,
  and `PROCq(y$+"a")` passes `"a"`. After `ENDPROC`/FN return the name
  exists and reads as 0 or `""`.
- A scalar `LOCAL` that did not exist is likewise present (0 or `""`) after
  return, including after an `ON ERROR LOCAL` unwind.
- Arrays (`LOCAL a()`, array formals) return to a present undimensioned
  name: reading an element is error 14 `Bad use of array`. This was already
  compiled correctly.
- Structures (`LOCAL s{}`, structure formals) return to an undeclared name:
  member reads are error 26 `No such variable`. This was already correct.

### Fix

`src/compiler/runtime.mjs`: `cb_capture` (formal discovery, which the
generated call already emits before evaluating actuals) and `cb_local` now
call `cb_ensure` before saving the binding. The restore therefore writes back
a defined zero or empty string. This is shared by all C99 profiles. The
compact `portable-integer` generator has no PROC/FN or LOCAL.

## Evidence

- `tests/compiler-wide-integer-cases.mjs`: 12 `%%` fixtures for both
  references, 13 binary64-only overflow fixtures, and 7 restored-binding
  fixtures. Each has a fixed byte anchor observed in the WASM reference.
- `tests/compiler-wide-integer-wasm.test.mjs`: native-compiled `binary64`
  C against the WASM reference, 32/32.
- `tests/compiler-wide-integer.test.mjs`: native-compiled `native-bbcsdl` C
  against the native reference, 19/19.
- `tests/compiler-wide-integer-wasm-targets.test.mjs`: real `wasm32-wasi` and
  `wasm32-brickwright` builds (Emscripten 3.1.64), run by `runCompiledWasm`
  and compared byte for byte with the WASM reference, 64/64.
- `tests/compiler-wide-integer-core.test.mjs` (in `test:compiler`): route
  scope plus ASan/UBSan (`-fsanitize=address,undefined
  -fno-sanitize-recover=all`) builds of every fixture against its anchor:
  32 binary64 and 19 native-bbcsdl on arm64.
- Existing int64 fixtures that were native-only now run on binary64 as well
  (array expressions, array parameters, array queries, RETURN parameters).
  Tests that asserted the old binary64 refusal now assert that the code
  compiles on the three routes and stays refused on boards.
- INPUT into `%%` (exact, truncated, out of range) was spot-checked against
  WASM and matches; it is not a fixture.
- Uncaught errors still use the compiled runtime's own fatal message format
  (for example `number too big for integer conversion`), as for every other
  compiled error. Under `ON ERROR`, `ERR` and `REPORT$` match the reference
  exactly.

## Inventory (`--primary-only`, wasm32-wasi/binary64)

See `inventory/before.txt` and `inventory/after.txt`.
