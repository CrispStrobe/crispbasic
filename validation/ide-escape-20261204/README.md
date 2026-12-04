# SDLIDE's startup OS commands and `@flags%`

SDLIDE lines 14–16 are `*ESC OFF`, `*SYS 4` and `*KEY 2 #`. The compiler
now treats a star command as the pinned tokenizer does: in a statement-start
position, the rest of the physical line is literal command text. Host
operations in revision 3 cover the commands: 17 sets or clears ESCDIS, 18
stores the `*SYS` byte, 20 defines a function key. Operation 19 reads
`@flags%`, which SDLIDE saves and tests around its message box (4881–4942).
Every other command is refused by the name the reference lookup would select,
and every other named system variable is refused by name.

The [unchanged-source audit](ide-audit.json) checks both locked IDE hashes on
36 catalog targets plus native binary64. All 37 SDLIDE routes now stop at
`HIMEM = PAGE + &1000000`, 17:1. All 37 TouchIDE routes still stop at the continued `ON` at
397:64. Neither emits C.

## Evidence

| Check | Result |
| --- | --- |
| [Command lookup](oracles/lookup-results.json) | The [harness](oracles/lookup-harness.mjs) compiles verbatim, hash-checked `bbccli.c` lines (table, `onoff`, the lookup in `oscli`) and compares them with `src/compiler/os-command.mjs`. It also includes verbatim `parse()` and the `case SYS`/`case KEY` bodies, with `error()` trapped by `setjmp`. All 2,357 texts match with Apple clang/libc and with [gcc/glibc on Linux x64](oracles/lookup-results-linux-glibc.json). They include 789 ESC, 346 SYS and 292 KEY texts, every `.` abbreviation of all 51 commands, the RUN fallback and the `*.` catalogue. The harness found that `*KEY n ""` is error 253 (every leading quote is skipped). |
| [Reference behavior](oracles/reference-native.json) | 123 programs ran in the pinned native console interpreter, built from this branch on Linux x64. Each prints the `@flags%` ESCDIS bit after marked lines. Cases cover 38 argument forms and 11 command spellings, from both prior states. They also cover THEN/ELSE/bare-ELSE positions, colon swallowing, quotes, `*|` comments, multiplication, procedures, loops and the IDE's save/restore sequence. |
| [Compiled behavior](oracles/compiled.json), [comparison](oracles/comparison.json) | The [probe](oracles/escape-probe.mjs) compiles the same programs for `wasm32-wasi`. `WAIT 0` replaces each flag read, and the recording host substitutes the state last set by operation 17. All 123 compiled programs built with Emscripten 3.1.64 and ran; their output equals the native reference byte for byte (zero mismatches, zero refusals). |
| WASM reference | [Not an oracle](oracles/reference-wasm.json): the restricted WASM host links no OSCLI and no system variables. All 123 programs refuse there by design. |

The browser SDL interaction suite has three new fixtures, and each one
compares the reference SDL interpreter with the compiled program and records
the exact operation sequence:

- `escape-disabled` presses the real Escape key during `GET` and `INKEY` with
  Escape disabled (both return 27), then during `GET` after `*ESC ON`
  (interruption). The compiled program made exactly `17[1]`, `4→27`,
  `3[60000]→27`, `17[0]` and then `GET`, which the Escape failed. The
  reference printed the same bytes and exited 17 at line 9.
- `system-flags` runs eight `*SYS` forms (decimal, hex, octal, sign, overflow
  into the char byte, no digits), three `*ESC` forms and the IDE's
  save/conditional-restore idiom. It prints the `*SYS` byte and the ESCDIS bit
  of `@flags%` after each one. The output is identical to the reference SDL
  interpreter, which is the only interpreter whose table has `*SYS`.
- `function-key` defines `*KEY 2 "ab|M"` and presses the real F2 key. Three
  `GET`s return 97, 98 and 13 through the original key reader. After `*KEY 2`
  clears the key, F2 returns its own code again. Requests were
  `20[2,97,98,13]`, `4`, `4`, `4`, `20[2]`, `4`, and the bytes are identical to the reference.

[Chromium run](browser/sdl-interaction-chromium.json.gz) on macOS arm64.
The SDL web pack (revision 3, 20 operations) and applications were built with
the pinned Emscripten 3.1.64, and the shared Chromium for Testing was used.
All 20 cases passed on `wasm32-wasi` and `wasm32-brickwright`, including the
existing readback, keyboard, mouse, timing, sound, cancellation and Escape
cases. [Log](browser/sdl-interaction-chromium.log.gz). An earlier run under a
host load average of about 270 timed out in two unrelated cases; this run,
on a quieter host, had none.

The first full SDL web build caught a real defect. In the pinned WASM headers
`flags` is a macro for `@flags%` at `sysvar+183`, not a symbol, so the host now
addresses that byte directly.

## Remaining boundary

- With Escape enabled, an Escape key still ends the compiled program through
  its host. It is not yet a trappable BASIC error 17 (`ON ERROR` cannot see it).
- The console interpreter has a different, 42-entry command table without
  `*SYS`. `*SYS` and `*KEY` are therefore checked against the SDL
  interpreter in the browser `system-flags` case and against the compiled
  `bbccli.c` code. Escape semantics are checked against the console too.
- The native SDL renderer's BASIC dispatcher gained `WHEN 17` (separate
  `*ESC OFF` / `*ESC ON` lines, so no ELSE is swallowed), plus `WHEN 18–20`. It has not run
  here: its pack builder is Linux-only and its tests have no key injection.
- `HIMEM = PAGE + &1000000` at 17:1 is the next SDLIDE refusal. It needs the
  P20-C2 hosted memory profile: line 4702 compares native pointers against
  `PAGE` and `HIMEM`.
