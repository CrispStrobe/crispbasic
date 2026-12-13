# Compiled SDL renderer development host

The Linux x64 development builder links an admitted BASIC program directly
with the pinned BBCSDL renderer and SDL2. The resulting ELF executable runs
the program as generated native code. It does not need Node, Python, a BASIC
interpreter, a graphics pipe or an interpreted request dispatcher to execute.
It does need the SDL2/SDL2_ttf system libraries and their dependencies.

This implements the renderer/readback bootstrap in **CBAPP-01b.1**. It is a
bounded development host, with one run per process. Keyboard, mouse, sound,
resource delivery, reusable BASIC instances and distributable packages remain
open in the [compiled application roadmap](../COMPILED-APP-ROADMAP.md).
The public `app build` command continues to report `app-host-unavailable`:
this builder does not satisfy its complete package contract.

## Build and run

On Linux x64, install a C99 compiler, Git, binutils, pkg-config, SDL2 and
SDL2_ttf development packages. For a Debian/Ubuntu development machine:

```sh
sudo apt-get install build-essential git binutils pkg-config libsdl2-dev libsdl2-ttf-dev
node scripts/build-compiled-app-sdl.mjs examples/compiler/compiled-app.json \
  --output app-sdl
./app-sdl/app
```

The builder checks the descriptor, source and capability requirements before
invoking the toolchain. It fetches the pinned BBCSDL source when needed,
verifies every selected source digest, and emits the same `direct-c-v1`
program and host header as `app emit-c`. It compiles the generated program
and provider as separate C translation units. The output directory must be
new. A failed build removes its own incomplete output; the final `app` name
is published only after link and dependency inspection succeed.

The example finishes promptly after drawing and printing its observations.
Capture the completed drawing and the exact callback traffic with:

```sh
./app-sdl/app --snapshot frame.bmp \
  --capture-vdu output.vdu --capture-requests requests.jsonl
```

`frame.bmp` is an RGB capture of the BASIC drawing surface, without the
presentation cursor. `output.vdu` records exact consumed bytes, including
NUL and high bytes. Each JSONL request records its sequence, preceding VDU
byte count, operation, arguments, status and results. WIDTH arguments are
bytes; other arguments are signed 32-bit words. A pending request cancelled
by window close has status `-3` and no result values.

For automated execution without a desktop session:

```sh
SDL_VIDEODRIVER=dummy SDL_RENDER_DRIVER=software ./app-sdl/app \
  --snapshot frame.bmp --capture-requests requests.jsonl
```

The bootstrap selects SDL's software renderer. A dummy-driver or Xvfb run
establishes automated drawing and event-loop behavior; it does not qualify
an actual desktop window session, GPU driver, installer or store package.

## Implemented operations and refusals

| Interface | Development host behavior |
| --- | --- |
| VDU bytes | Ordered text, screen modes, palette, user characters and drawing through the pinned, locally patched renderer |
| POINT, TINT | Pixel readback after all earlier VDU bytes; POINT uses the active palette |
| POS, VPOS | Reference cursor normalization and text-window-relative coordinates |
| GET(x,y), GET$(x,y) | Screen character readback, including the reference's packed UTF-8 bytes |
| WIDTH | Counted strings up to 65,536 bytes, including NUL, high bytes and VDU command filtering |
| TIME, RND initialization | Monotonic elapsed centiseconds supplied by the direct host |
| Escape report operation 21 | Validated error-handler notification; keyboard Escape input is not implemented |
| END, QUIT, BASIC errors | The generated entry returns its status; the worker joins before renderer destruction |
| Window close, SIGINT, SIGTERM | Cooperative cancellation, callback wakeup and joined worker shutdown |

The builder rejects declared or inferred keyboard, mouse and audio
capabilities, byte `INPUT`, WAIT requests, resource entries and other targets
before it creates a runnable result. Raw VDU bytes can encode services that
the compiler cannot infer statically. Bell, printer and paged-input controls
therefore fail explicitly at execution. Custom mode dimensions are bounded
by the renderer's owned screen texture; invalid dimensions also fail.
These failures do not select an interpreter or another provider.

The descriptor's `clock` capability permits TIME and RND initialization.
WAIT is a separate typed graphics operation and is not supplied by this
renderer slice. Dynamic BASIC, files, SYS, guest assembly and native module
loading retain the existing [application-profile refusals](../COMPILED-APPS.md).

## Threading and lifetime

SDL initialization, window events, rendering, presentation and readback all
run on the main thread. A joined SDL worker calls
`crispbasic_app_run_controlled`. Its byte and request callbacks use one
bounded synchronous mailbox, preserving BASIC output/request order.
The display consumes each byte before acknowledging it. Readback buffers
remain borrowed only for the blocked callback's lifetime.

The compiler's cancellation poll reads a synchronized flag. When the main
thread receives close, it sets that flag and wakes any waiting callback.
The mailbox mutex prevents cancellation from releasing a buffer while the
renderer still accesses it. The generated entry returns `-3`, outside BASIC
`ON ERROR`; the bootstrap joins the worker, then destroys the renderer,
condition variable and mutex. Cooperative polling cannot interrupt an
arbitrarily long native runtime operation or blocked diagnostic-file write.

The process returns the BASIC status for ordinary completion, **130** for
controlled cancellation, **70** for bootstrap, provider or capture failure,
and **64** for invalid launcher options. Diagnostic stderr records the
returned BASIC status and worker join. A provider failure may cause the
entry itself to return `-3` during cleanup while the process reports **70**.

For reproducible shutdown checks, the development launcher can enqueue a
real SDL_QUIT event after a deadline, or while a selected request is pending:

```sh
node scripts/build-compiled-app-sdl.mjs examples/compiler/compiled-app-cancel.json \
  --output app-sdl-cancel
./app-sdl-cancel/app --close-after-ms 100
./app-sdl/app --close-on-request 1 --capture-requests cancelled.jsonl
```

These options exercise the same event handler as window close. The timed
example uses the existing deliberately endless BASIC fixture. Neither case
makes the generated unit reusable: BASIC globals and allocations still
belong to one process invocation. The upstream graphics module also retains
a process-global polygon scratch cache without an exported destructor.
CBAPP-02b.2 owns their reclamation and a future restartable instance contract.

## Source, fonts and linked dependencies

The selected source commit and hashes come from
[`sdl/upstream.lock.json`](../sdl/upstream.lock.json). The renderer objects are
`bbcvdu`, `bbcvtx`, `flood`, `SDL2_gfxPrimitives` and `SDL2_rotozoom`.
The build applies the existing Linux renderer patches, including software
bitwise rectangle handling and cursor guards. The new C adapter owns the
window, renderer, character map, palette, geometry, font/cache and drawing
state these modules need.

The generated font C contains only the two necessary bitmap tables from
the pinned data source: 2,048 `bbcfont` bytes and 5,120 `ttxtfont` words.
Extraction verifies unique source markers, permitted NASM data directives,
element widths, counts and the canonical table digests. It retains the
original copyright and license text. The interpreter's combined assembly
data object and its function/system-variable tables are not linked.

The output includes:

- `program.c`, `crispbasic-app-host.h` and `app-plan.json` for the emitted
  program and its source/descriptor identities.
- `build-receipt.json` for compiler, SDL versions, raw and patched source
  hashes, provider inputs, font identities, commands and linked artifacts.
- `app.map`, program/final symbol inventories, ELF dynamic entries and the
  resolved shared-library inventory with hashes.
- Original upstream sources and selected SDL notices under `notices/`,
  alongside the CrispBASIC and BBCSDL licenses.

The builder requires the controlled compiled entry and refuses known
interpreter symbols in the final executable. Its receipt records whether
the `stb_image` and `dr_mp3` implementations embedded in the upstream
rotozoom source survived section garbage collection. Preserve their original
notices regardless; use the actual link inventory for any future package.

Shared libraries remain system dependencies and are not redistributed by
this builder. Their full resolved link closure is recorded; SDL may also
load platform driver modules at execution time. Packaging, platform
baselines, relocation, additional dependency notices and any replacement or
relinking obligations remain CBAPP-03/04 work. The receipt deliberately keeps
`readiness.nativePackage`, `desktopWindowQualified`, `resourceDelivery` and
`reusableInstances` false.

## Build API and qualification

`buildCompiledAppSDL(descriptorPath, outputDirectory, options)` is exported
by `scripts/compiled-app-sdl-build.mjs`. `--upstream` accepts an existing Git
checkout or a raw source tree; both must supply the pinned, hash-matching
files. `--cc` selects the C compiler. An API caller may supply `sdlCflags`,
`sdlLibs` and `sdlNotices` for a development SDK outside the system prefix.
The equivalent environment variables are `CRISPBASIC_APP_SDL_CFLAGS`,
`CRISPBASIC_APP_SDL_LIBS` and `CRISPBASIC_APP_SDL_NOTICES`, containing JSON
arrays or a component-to-notice-path object. Compiler/linker arguments are
passed as arrays without a shell.

Run the dedicated qualification with the real SDL dependencies installed:

```sh
CRISPBASIC_REQUIRE_APP_SDL=1 npm run test:compiled-app:sdl
```

For differential checks, first build the full pinned reference using
`npm run build:sdl:native`, then set
`CRISPBASIC_REQUIRE_APP_SDL_REFERENCE=1`. The Linux x64 SDL CI job requires
both providers and runs this suite under Xvfb/software rendering. The
suite compares independent readback anchors, exact output bytes and complete
RGB frames, checks text/UTF-8/control-byte behavior, inspects native symbols
and dependencies, and closes compute-only and pending-readback programs.
Missing reference prerequisites are reported as skipped unless the
require-reference flag makes them mandatory.
