# SDL_ttf and pointer parameters in SYS; RETURN calls with self-restoring FN actuals

Branch `work/ide-ttf-20261204`, from `work/ide-escape-20261204` (`a131a11`).
Reference: pinned BBCSDL `6c302988`, native route (memory profile 1,
`native-bbcsdl` numbers), macOS arm64.

This step closes two SDLIDE groups:

1. the SYS names that `lib/script.bbc` uses (29 refusals, all of them
   SDL_ttf or SDL render calls), and
2. SDLIDE's own RETURN-argument refusals, 4287–4290, with the code
   `unsupported-return-string-side-effect`.

The SYS contract is an extension of
[ide-sys-20261204](../ide-sys-20261204/README.md) (operation 22) and
[ide-vdu-20261204](../ide-vdu-20261204/README.md) (renderer memory,
operations 50–53, and structure arguments). No new host operation is
needed. The graphics ABI stays at revision 5.

## How the reference resolves `TTF_...` names

- `SYS "name"` calls `sysadr()` (bbcmos.c). Outside Android and iOS
  (`useGPA = 0`), `sysadr()` is `dlsym(RTLD_DEFAULT, name)`.
- The pinned macOS arm64 runtime (`.build/sdl/native/macos-arm64/runtime/bbcsdl`)
  links SDL2 2.32.8 and **SDL2_ttf 2.24.0 statically**
  (`runtime/notices/dependencies.json`, `"linkage": "static"`). It exports
  every SDL and SDL_ttf symbol (`nm -gU` lists 2,864 text symbols, including
  `_TTF_SizeUTF8`, `_TTF_RenderUTF8_Shaded`, `_TTF_SetFontDirection` and
  `_TTF_SetFontScriptName`). So `dlsym` finds them in the executable itself.
  Linux builds link with `-rdynamic` for the same effect.
- The build has no HarfBuzz. `TTF_SetFontDirection` and
  `TTF_SetFontScriptName` therefore resolve, so `IF SYS("TTF_SetFontDirection")`
  in `PROC_script` is TRUE, but both return -1. Both sides print -1.
- In the compiled program, a SYS call runs in the renderer, which is the
  same pinned executable. Its BBCSDL dispatcher resolves the name with its
  own `SYS(name$)` and calls it with its own `SYS`. Name lookup, the GUI
  thread rule (an argument equal to `@memhdc%` runs the call through
  `guicall`, bbexec.c) and the return register are therefore the
  reference's.

## Contract

### New table entries (`src/compiler/sys-call.mjs`)

| Name | Parameters |
|---|---|
| `SDL_ComposeCustomBlendMode` | 6 × int |
| `SDL_CreateTextureFromSurface` | int, int |
| `SDL_DestroyTexture` | int |
| `SDL_FreeSurface` | int |
| `SDL_QueryTexture` | int, ptr4, ptr4, ptr4, ptr4 |
| `SDL_RenderCopy` | int, int, rect, rect |
| `SDL_SetTextureBlendMode` | int, int |
| `TTF_RenderUTF8_Blended` | int, cstr, int |
| `TTF_RenderUTF8_Shaded` | int, cstr, int, int |
| `TTF_SetFontDirection` | int, int |
| `TTF_SetFontScriptName` | int, cstr |
| `TTF_SizeUTF8` | int, cstr, ptr4, ptr4 |

Fonts (`@vdu.hf%`), surfaces and textures are renderer pointers, passed as
integers. An `SDL_Color` is passed by value in one integer register, as
`script.bbc` passes `C%`.

Every name in SDLIDE and in every library it INSTALLs is now in the table
(60 literal names; checked by scanning the decoded sources). `SYS "system"`
(SDLIDE 3470, 3472) is still listed as refused. It is not a missing name; it
needs the launch contract (W5).

### Pointer parameters

Two new parameter kinds name bytes that the function uses:

- **`ptr4`**: a 4-byte `int` or `Uint32` that the function writes and may
  read, e.g. `TTF_SizeUTF8`'s `w` and `h`, or `SDL_QueryTexture`'s
  outputs.
- **`rect`**: a 16-byte `SDL_Rect` that the function reads, e.g.
  `SDL_RenderCopy`'s `srcrect` and `dstrect`.

**Compile time.**

- `^` is admitted only at a pointer parameter, and only as a whole
  argument. The admitted forms are:
  - `^var` (static, dynamic or array element);
  - `^s.m` (a scalar member of a structure that is not nested and is not an
    array element; new in this step);
  - `^@vdu.member`.
- A value parameter keeps the refusal: "passes an address in the compiled
  program's memory".
- `^x% + 4` is refused: "must be ^variable alone".
- A string at a pointer parameter is refused, as at an `int` parameter.
- `^s.m` has the reference's semantics (`getput`): the member's address in
  the structure's data. Taking it gives the structure heap bytes if it has
  none yet, as a struct used as a value does. From then on the structure is
  a struct view (ide-vdu-20261204).

**Run time** (`cb_sys_pointer_in`/`_out`, `src/compiler/raw-memory.mjs`).
All arguments are evaluated left to right first. Then each pointer argument
is classified:

| Value | Handling |
|---|---|
| 0 | Passed as NULL. |
| Below &10000 | Refused. The reference's callee would dereference it. |
| Renderer address (not this program's) | Passed unchanged. |
| Address in this program's own memory: the reservation, the static block `@%`/`A%`–`Z%`, or a registered region | Copied, see below. |

A copy works like this:

1. The current bytes are read with `cb_raw_read`, which flushes struct views
   and encodes images.
2. They go into a renderer block from `SDL_malloc`, which the provider admits
   as a region.
3. The function receives the block's address.
4. After the call, a `ptr4` block is read back and written into this
   program's memory with `cb_raw_write`. That decodes the bytes into the
   variables they encode, so `W%`, `a%(1)`, `rc.w%` and `!b%%` all see the
   new value.
5. `SDL_free` releases the block.

If the function does not write (for example `TTF_SizeUTF8` with a NULL
font), the variable keeps its value, as in the reference. Without raw memory
in the program, no address can be the program's own, so pointer arguments
pass unchanged.

Two copied arguments over the same bytes (`^W%, ^W%`), or a copied argument
inside a structure argument of the same call, are refused at run time. Each
would get its own block, so the callee could not see its own writes through
the other one.

**Provider** (`src/native-sdl-graphics.mjs`, `src/renderer-memory.mjs`).
When the call executes, every nonzero pointer argument must lie inside one
region the renderer reported or allocated (VDU variables, palette,
`SDL_malloc` blocks, clipboard text), with its 4 or 16 bytes, and must be
writable for `ptr4`. Anything else is refused before the renderer sees it.
For example, `SYS "TTF_SizeUTF8", 0, "x", &23456789, 0` is refused with
"renderer memory &23456789 (4 bytes) is outside every region". The
reference would write to that address.

### RETURN calls whose actuals call an FN with its own formal of the name

SDLIDE 4287–4290:

```
PROCcentretext(X%, FN_stringwidth(" OVR "), LEFT$("OVR", oldo%))
DEF PROCcentretext(RETURN X%, W%, a$)
DEF FN_stringwidth(a$)              (dlglib)
```

Until now, any FN actual that could bind or write the string formal's name
`a$` refused the call. The refusal exists because the reference raises
error 31 when an actual moves a saved string formal, but keeps in-place
edits of its saved allocation (bbexec.c `argue`). Compiled value-owned
strings cannot reproduce that distinction.

An FN with its **own value formal** of that name cannot cause either
effect. `argue` saves the caller's descriptor (pointer and length) and
orphans it. Every write in the FN body, and in the routines it calls, goes
to the FN's own binding. On return, `resloc` frees that binding and restores
the saved pointer and length exactly. So such a call no longer counts as a
write (`mayWriteScalar(..., restoredFormals)`).

The call stays refused if any of these holds:

- the FN's formal of that name is a RETURN formal (it writes back);
- the FN reaches the name through LOCAL or a plain assignment instead;
- the FN's body (followed through its calls) may touch program memory
  (indirection, SYS, DIM, CALL). Raw memory could edit the saved bytes in
  place.

Stores and LOCALs of a VDU member such as `@vdu.l.x%` in `FN_stringwidth`
write renderer memory, so they do not count as touching program memory
(`mayTouchMemory(..., programOnly)`). Only this RETURN check uses the
relaxed rule. The slice check (`reentrant-slice`) is unchanged.

## Declared differences

- **Thread races in the reference.** An SDL_ttf call without `@memhdc%` runs
  on BBCSDL's interpreter thread. Meanwhile the GUI thread may still be
  drawing earlier `PRINT` output with the same font. Unsynchronised, the
  reference itself varies between runs. Observed: `PROC_cp2xy@script` gave
  25 or 26 pixels for "Hel", and once exited with status 1. The compiled
  renderer has the same structure, because the dispatcher does not sync
  before operation 22, matching the reference's timing. Every probe
  therefore syncs (`IF POS REM sync`) after a font change and after output
  that precedes such a call. With the syncs, three consecutive reference
  runs were identical. In SDLIDE's own path, `PROC_script` calls
  `PROC_cp2xy` straight after `SDL_DestroyTexture …, @memhdc%`, a GUI-thread
  call, so that path is already synchronised.
- **Blocks for copied pointers** live only for the duration of the call. If
  the call is abandoned (Escape reported by the renderer before it runs),
  the block is not freed. Structure arguments already behave this way.

## Verification (macOS arm64, pinned BBCSDL 6c302988)

| Check | Result |
|---|---|
| Unit tests, `tests/compiler-sys-core.test.mjs` (in `test:compiler`) | 4 new tests: table entries, compile shape and refusals for pointer parameters; a compiled C99 program against an independent fake renderer that implements operations 22 and 50–53, with exact order (malloc, write, malloc, write, call, read, free, read, free), block substitution, write-back into `W%` and `rc.h%`, NULL passed, a renderer block passed unchanged; run-time refusals of overlapping and low pointers; the provider's region check. |
| RETURN fixtures, `tests/compiler-return-parameter-cases.mjs` | 2 new execution cases, `restored-formal-fn-argument` (the SDLIDE shape) and `restored-formal-nested` (writes in the FN and in a PROC it calls, `MID$` in place, an empty formal). Run against the native console reference in `test:compiler:parity:guest` (`compiler-return-parameter.test.mjs`, with its core file): 64/64 pass. The `binary64` profile against the WASM reference (`compiler-return-parameter-wasm.test.mjs`, `test:compiler:wasm-parity`): 48/48 pass. 2 new refusal fixtures stay refused (LOCAL in the FN; an FN with a RETURN formal of the name, which is error 31 in the reference). |
| Sanitizers, RETURN cases | `oracles/return-sanitizers.mjs`: both new cases under UBSan and ASan+UBSan print the reference bytes, with no diagnostics (4/4). |
| `test:compiler` | 3,277 tests: 3,243 pass. The 2 failures are the RP2040 and cross-build tests, which need an `arm-none-eabi` newlib this machine does not have; they fail the same way on the base (see ide-vdu-20261204). |
| Real renderer, `tests/native-sdl-sys.test.mjs` | 2 new tests. A compiled `TTF_SizeUTF8` into `^W%`/`^H%`, a NULL-font call that leaves `rc{}` unchanged, `TTF_RenderUTF8_Shaded` → `SDL_CreateTextureFromSurface` → `SDL_QueryTexture` into `^rc.w%`/`^rc.h%` → `SDL_RenderCopy … rc{}`: bytes equal to the reference's. The provider refuses a pointer outside every region. |
| [Reference comparison](oracles/ttf-probe.mjs) | PROBE_RESULT |
| Inventory (`scripts/inventory-ide.mjs --primary-only`) | See below. |
| [Audit](ide-audit.json) | First refusals unchanged: SDLIDE native 1567:1 `*RUN` (owned by the CHAIN/`*RUN` branch); TouchIDE native 327:1 `CALL Sort%%` (sortlib). |

### The probe cases

- `names`: the 12 new names resolve.
- `font-handle`: `@vdu.hf%` before and after `*FONT`.
- `direction-script`: both HarfBuzz setters, including a NULL font.
- `size-variables`: `TTF_SizeUTF8` into static, dynamic, array-element,
  structure-member and `DIM`-block integers, for four strings (one UTF-8
  built with `CHR$`), a NULL font (no write, -1) and a NULL `w`.
- `pipeline-shaded`, `pipeline-blended`: the library's render, texture,
  query (format, access, `^rc.w%`, `^rc.h%`), blend, copy with and without
  `src{}`, then a TINT checksum of the drawn pixels.
- `compose`: `SDL_ComposeCustomBlendMode` on both threads.
- `script-vdu5`: `PROC_script` verbatim in all 8 GCOL modes, with
  `@vdu.l.x%`/`@vdu.l.y%` after each, plus a TINT checksum.
- `script-vdu4`: `PROC_script` with VDU 4 text, the caret, and SDLIDE's
  `PROC_script("", "Latn", 0)` reset.
- `scriptsel`: `PROC_scriptsel` with a selection, in dark and light modes,
  LTR and RTL, with carets and a checksum.
- `cp2xy`: `PROC_cp2xy@script` for n = -1..6, and `FN_upos@script` on
  UTF-8.
- `script-no-font`: the library with no TTF font (`@vdu.hf% = 0`).
- `sdlide-statusbar`: SDLIDE 4282–4290 with dlglib's `FN_stringwidth`, i.e.
  the RETURN form of step 2 drawn in the real renderer, with a checksum.

Inputs that differ between the two sides are made identical. Strings use
`CHR$` because `scripts/run-sdl-native.mjs` re-encodes Latin-1 source text
as UTF-8 for the reference.

## Inventory, native/native-bbcsdl (`--primary-only`)

| Program | Before (`a131a11`) | After |
|---|---:|---:|
| SDLIDE | 64 (own 13, script 29, dlglib 10, sortlib 12) | **31** (own 9, dlglib 10, sortlib 12) |
| script (standalone) | 29 | **0** |
| TouchIDE | 19 | 19 |
| dlglib | 10 | 10 |
| sortlib | 7 | 7 |
| stringlib | 1 | 1 |

`wasm32-wasi/binary64`: SDLIDE 821 → 817 (the four RETURN calls). SYS stays
refused on that route. Files: `inventory-before/`, `inventory-after/`.

## Still open (SDLIDE on the native route)

SDLIDE's own remaining refusals:

- **`*RUN`** 1567, 3450, 3456: owned by the CHAIN/`*RUN` branch.
- **`SYS "system"`** 3470, 3472: needs a launch contract (W5).
- **`$^b&(0)`** at 1671 ("expected a static variable name"): `LOCAL` of a
  string at a byte array's address.
- **`CALL`** at 2150 and 3240 (native calls, sortlib's `Sort%%`): owned by
  the rest branch.
- **`*LOWERCASE ON`** at 4179.

Linked remaining refusals:

- **dlglib:** RETURN structure members in `FN_textbox@dlg` (9) and its
  RESTORE LOCAL form (1). Owned by the rest branch.
- **sortlib (12):** owned by the rest branch.

There are no SDLIDE RETURN diagnostics left on this branch. The remaining
"RETURN-argument forms" (9) are dlglib's structure members.
