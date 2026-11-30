# Shared SDL graphics and compiled output

CrispBASIC's full native and web bundles use the same pinned BBCSDL VDU,
plotting, text and palette implementation. The independent compiler emits the
corresponding VDU bytes. The `render` command connects these routes: it packages
a captured byte stream with the existing SDL renderer, as a Linux application
or a single offline HTML page.

The BASIC program runs as generated machine code when its output is captured.
The viewer then runs a small fixed BASIC reader inside the SDL host. It does
not rerun the original program or use a second drawing implementation.

## Compile and display

Build the required SDL pack using [SDL-BUNDLING.md](SDL-BUNDLING.md) or
[SDL-WEB.md](SDL-WEB.md), then:

```sh
node bin/crispbasic.mjs compile examples/compiler/graphics.bas -o .build/graphics
.build/graphics > .build/graphics.vdu

# One graphical web document, with no runtime or data sidecars
node bin/crispbasic.mjs render .build/graphics.vdu --target web -o .build/graphics.html
node bin/crispbasic.mjs serve .build/graphics.html

# A native Linux viewer; press a key or close its SDL window to finish
node bin/crispbasic.mjs render .build/graphics.vdu --target linux-x64 -o .build/graphics-viewer
.build/graphics-viewer
```

The input is a raw binary stream. Keep NUL, CR, LF and bytes above 127 exactly
as emitted; a UTF-8 conversion or text-mode newline translation can change the
commands. On Windows, use a byte-preserving capture mechanism such as Node's
`spawnSync` with `encoding: 'buffer'` and `writeFileSync(result.stdout)`. The
native Windows compiler runtime itself configures its C standard streams for
binary I/O.

`--runtime-pack PATH` selects an existing verified SDL pack. `--title TEXT`
sets the web page title and the bundled title metadata; it does not override
the native SDL window caption. `--force` permits replacement of an existing output,
but never the input stream or its symlink/hard-link aliases. The underlying
bundler's runtime-file protections also apply. `--json` returns
the artifact identity and the input stream's byte count and SHA-256.

The default web viewer completes and retains its canvas. A native viewer
waits for a key after the final byte; closing its window also ends it.
`--no-hold` makes it exit after
replay for batch use. There is no added `MODE`, `CLS`, prompt or newline:
the stream owns the display state. An empty stream remains empty.

## Reusable Node API

```js
import {readFile} from 'node:fs/promises';
import {bundleVDU} from '@crispstrobe/crispbasic/graphics';

const filename = '.build/graphics.vdu';
const result = await bundleVDU(await readFile(filename), {
    filename,
    target: 'web',
    output: '.build/graphics.html',
    runtimePack: '.build/sdl-web'
});
console.log(result.path);
```

The API takes a snapshot of the supplied bytes and stores them as a binary
asset, alongside a replay receipt. A fixed reader checks EOF before each read
and sends each byte through `VDU`. It neither interpolates the bytes into
BASIC source nor uses `PRINT`. The 16 MiB input limit is checked before
packaging. The normal bundle receipt and license notices remain embedded.

## What is shared

| Producer or host | Graphics behavior |
| --- | --- |
| Full native SDL interpreter | The pinned BBCSDL renderer, plus its native input, readback, sound and host facilities |
| Full SDL web interpreter | The same renderer compiled to WASM, with browser-specific input, files and audio constraints |
| Independent C99 compiler | Emits VDU for its documented graphics subset; `COLOUR`/`COLOR`, `GCOL`, modes, origins, lines, circles, ellipses, rectangles and raw VDU are supported |
| `render` / `bundleVDU` | Replays captured bytes through a full SDL host; native Linux x64/ARM64/ARMv7 or offline web |
| Restricted interpreter sessions | Emit raw bytes; consumers can capture them for replay or supply their own display |
| Brickwright canvas preview | A separate partial renderer, with the limits in [PORTABILITY.md](PORTABILITY.md); this change does not replace that consumer |
| Compact C89 and small-device targets | Their documented console/device contracts; the availability of a desktop viewer does not install SDL or graphics hardware on a target |

The compiler's colour forms are:

```basic
COLOUR 3
COLOUR 129
COLOUR 1,4
COLOUR 2,0,180,220
```

These select text foreground/background, map a logical palette entry, and
define an RGB entry respectively. `COLOR` is an equivalent spelling.
Arguments are evaluated once in source order before a complete command is
emitted, including when expressions have side effects or fail.

## Replay boundaries

Replay preserves display commands and their order. It does not preserve the
original time between commands, keyboard/mouse input, `SOUND`/`ENVELOPE`, file
operations, or graphics-query results. `POINT`, `TINT`, `WIDTH(string$)` and
other readback require a live graphics host; they have not been added to the
compiler by this bridge. Incomplete or unsupported VDU sequences retain the
selected SDL host's behavior rather than being rewritten by a new decoder.

The full web pack still needs HTTP with cross-origin isolation headers. The
native packs still require their platform libraries and drivers; ARMv7 full
SDL requires NEON and the hard-float ABI. See the
[platform support matrix](PLATFORM-SUPPORT.md) for host and target coverage.

## Qualification

Colour-command tests compare generated executables against actual pinned
native and WASM interpreters, including fixed byte anchors, argument ordering,
conversion errors and source locations. Replay tests cover raw-byte identity,
empty streams, asset lifetime, input/output alias protection and the real SDL
renderer. The browser gate compares compiled output with separately served
full SDL source, then checks the offline replay's captured bytes and rendered
pixels. Applicable native SDL jobs execute the same replay tests natively on
x64 and ARM64, and through QEMU CPU emulation on ARMv7.

```sh
node --test tests/compiler-colour-core.test.mjs tests/compiler-colour.test.mjs tests/compiler-colour-wasm.test.mjs
node --test tests/vdu-replay.test.mjs
npm run test:bundle:sdl-native
npm run test:bundle:sdl-web
```

Missing runtimes fail these execution suites. The session's
[qualification record](validation/shared-graphics-platforms-20261130/README.md)
distinguishes completed executions from pending hosted jobs.
