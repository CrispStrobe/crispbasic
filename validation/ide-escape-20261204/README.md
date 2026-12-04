# SDLIDE's `*ESC OFF` and the Escape-state request

SDLIDE line 14 is `*ESC OFF`. The compiler now treats a star command as the
pinned tokenizer does: in a statement-start position, the rest of the physical
line is literal command text. `*ESC` compiles to graphics operation 17
(revision 3), which sets or clears the host interpreter's ESCDIS bit. Every
other command is refused by the name the reference lookup would select.

The [unchanged-source audit](ide-audit.json) checks both locked IDE hashes on
36 catalog targets plus native binary64. All 37 SDLIDE routes now stop at
`*SYS 4`, 15:1. All 37 TouchIDE routes still stop at the continued `ON` at
397:64. Neither emits C.

## Evidence

| Check | Result |
| --- | --- |
| [Command lookup](oracles/lookup-results.json) | The [harness](oracles/lookup-harness.mjs) compiles verbatim, hash-checked `bbccli.c` lines (table, `onoff`, the lookup in `oscli`) and compares them with `src/compiler/os-command.mjs`. All 1,741 texts match, including 789 that resolve to ESC, every `.` abbreviation of all 51 commands, the RUN fallback and the `*.` catalogue. |
| [Reference behavior](oracles/reference-native.json) | 123 programs ran in the pinned native console interpreter, built from this branch on Linux x64. Each prints the `@flags%` ESCDIS bit after marked lines. Cases cover 38 argument forms and 11 command spellings, from both prior states. They also cover THEN/ELSE/bare-ELSE positions, colon swallowing, quotes, `*|` comments, multiplication, procedures, loops and the IDE's save/restore sequence. |
| [Compiled behavior](oracles/compiled.json), [comparison](oracles/comparison.json) | The [probe](oracles/escape-probe.mjs) compiles the same programs for `wasm32-wasi`. `WAIT 0` replaces each flag read, and the recording host substitutes the state last set by operation 17. All 123 compiled programs built with Emscripten 3.1.64 and ran; their output equals the native reference byte for byte (zero mismatches, zero refusals). |
| WASM reference | [Not an oracle](oracles/reference-wasm.json): the restricted WASM host links no OSCLI and no system variables. All 123 programs refuse there by design. |

The browser SDL interaction suite has a new `escape-disabled` fixture. It
presses the real Escape key during `GET` and `INKEY` with Escape disabled
(both return 27), then during `GET` after `*ESC ON` (interruption). It
compares the reference SDL interpreter with the compiled program and records
the exact operation sequence. PENDING_BROWSER

## Remaining boundary

- With Escape enabled, an Escape key still ends the compiled program through
  its host. It is not yet a trappable BASIC error 17 (`ON ERROR` cannot see it).
- `@flags%` is not compiled, so SDLIDE's dialog save/restore at 4881–4942
  cannot read the state back yet.
- `*SYS 4` at 15:1 is the next SDLIDE refusal, then `*KEY 2 #` and HIMEM.
