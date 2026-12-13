# Compiled SDL renderer source boundary

**CBAPP-01b.1** now has a [Linux x64 SDL2 development bootstrap](compiled-app-sdl.md)
using the source boundary below, ordered VDU output and synchronous graphics
readback. Its main-thread display and compiled worker use
[cooperative cancellation](compiled-app-host.md#cooperative-cancellation)
and join before renderer destruction. This document retains the extraction
rationale and acceptance requirements. Input/audio, reusable instances and
graphical package delivery remain separate work.

## Checked source boundary

The source pin is BBCSDL `6c302988ee2a08c5f9a65fa3eb8e76bcacc6079f`, with
per-file identities in [the SDL lock](../sdl/upstream.lock.json). On 13 December
2026 the following hash-checked sources were compiled and combined into a
relocatable object with `cc -r`:

| Source in the pinned tree | Responsibility |
| --- | --- |
| `src/bbcvdu.c` | VDU/text/graphics, cursor and readback |
| `src/bbcvtx.c` | Teletext and flash state |
| `src/flood.c` | Flood fill |
| `src/SDL2_gfxPrimitives.c` | Shapes, bitmap characters and transforms |
| `src/SDL2_rotozoom.c` | `rotateSurface90Degrees` and `zoomSurface`, required by gfx |

The combined object had no undefined references to `basic`, `expr`, `lexan`,
`xeq`, `error` or `trap`. Its unresolved dependencies were SDL/TTF, libc/libm,
renderer state, font arrays and optional graphics callback slots. This is
object-level evidence: final linking, dependency inspection and SDL execution
remain required.

Reuse `xeqvdu_`, `vduchr_`, `vtint_`, `getcsr_`, `getchar_` and `getwid_`.
Apply the existing [Linux renderer patches](../sdl/patch-upstream.mjs),
including the cursor guard and software bitwise rectangle behavior, before
comparing with the qualified reference. Raw upstream output alone does not
establish parity with the repository's patched renderer.

Provide owned state using the declarations in pinned `include/bbcsdl.h`:

- Window/renderer, clipping, presentation and platform state.
- Font cache, character map, user characters and the two built-in font tables.
- Text/graphics geometry, palette, VDU flags, cursor and drawing state.
- Pan/zoom state and optional GL/render-flush function slots.

Do not link the complete `bbdata_x86_64.nas` data object. Its common data
section contains the system-variable table and function table, with pointers
to interpreter operations such as `loadn`, `loads`, `expr`, `lexan`, `token`
and `xeq`. Section garbage collection does not separate those tables from the
renderer globals within that section.

Extract only the necessary built-in font data into generated C, preserving
upstream notices and checking source markers, counts and canonical digests:

| Table | Canonical data | SHA-256 |
| --- | --- | --- |
| `bbcfont` | 2,048 bytes | `6395ccd7052e97f115b6fea9d1a16befcb33b609404c94f1c0321d9db90d1e52` |
| `ttxtfont` | 5,120 16-bit words, encoded little-endian for hashing | `52035cd2e3bd22d67bc613466b6d603f7962a3c147c3ce68f5af39e876518a84` |

`SDL2_rotozoom.c` embeds `stb_image` and `dr_mp3` implementations. Preserve
their source notices and inspect the final link map before deciding whether
those components are retained. The final package inventory must follow the
actual linked objects and libraries.

## Bootstrap and execution acceptance

Use pinned `bbcsdl.c` as a reference for renderer creation, target textures,
presentation and initialization. Its complete `main` allocates interpreter
memory, loads BASIC and starts an interpreter thread, so it is not the AOT
bootstrap. Its KILL-flag shutdown also relies on interpreter polling.

The new bootstrap should keep SDL rendering on the main thread and execute
the generated entry on a joined worker. Its ordered queue must acknowledge
readback only after preceding VDU bytes are applied. On close, set a
synchronized cancellation flag and wake outstanding callbacks; join the
worker before releasing renderer/context state.

The CBAPP-01b.1 qualification requires:

1. Link the generated program and provider separately. Inspect the final link
   map and symbols for the compiled entry and absence of an interpreter or
   interpreted request dispatcher.
2. Execute mode changes, text, primitives, palette and POINT/TINT, cursor,
   character and WIDTH readback. Compare exact VDU bytes, request ordering
   and pixels with the pinned reference, including software bitwise drawing.
3. Close during a compute-only loop and pending readback; verify cancellation,
   worker join and no access after context destruction.
4. Reject unsupported input/audio capabilities and missing dependencies before
   producing a runnable package. Record dummy/software or Xvfb evidence
   separately from an actual desktop window session.

## Input and audio follow-up

CBAPP-01b.2 owns keyboard queues/scancodes, mouse coordinates and BBC sound.
Pinned `bbcmos.c` contains the noise/frequency/amplitude/harmonic tables and
`envel`, `sound`, `quiet`, `note`, `tone` and `stick`. Its startup initializes
waveforms, stereo mix and default tempo; `bbcsdl.c` owns the device callback
and wave-open/close events. Queue-full SOUND currently calls `trap()`, which
must be replaced with provider-controlled cancellation. Preserve alignment
and sample semantics and compare PCM independently. Matching pitch alone
does not qualify the audio path.

Window/input/audio cleanup and owned BASIC allocations still need the wider
[CBAPP-02 lifetime acceptance](../COMPILED-APP-ROADMAP.md#cbapp-02--compiled-entry-event-loop-and-lifetime).
