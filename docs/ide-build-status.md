# Building and running the IDE

Status: 3 December 2026.

CrispBASIC can build the native BBCSDL graphical host and use it to run the
upstream BASIC-written SDLIDE. A fresh Linux x64 build has opened the unchanged
SDLIDE, edited and saved a file, run it, returned to the editor, quit cleanly,
and reopened and run the saved file. The independent
BASIC-to-C compiler cannot yet compile the complete SDLIDE or TouchIDE.

Three separate deliverables matter here:

| Deliverable | Current position |
| --- | --- |
| Native graphical interpreter | Buildable for the seven native targets below; existing SDL application gates exercise their host and packaging contracts. |
| IDE running on that interpreter | A verified development resource stage and real Linux x64 open/edit/save/run/return/quit/reopen evidence are available. Full installed-package, debugger/add-in and per-platform GUI qualification remain open. |
| IDE compiled independently to C/native code | Both unchanged IDEs are refused on every audited compiler route. Embedding the interpreter with BASIC source does not establish this capability. |

The [source lock](../ide/upstream.lock.json) identifies SDLIDE and TouchIDE at
BBCSDL commit `6c302988ee2a08c5f9a65fa3eb8e76bcacc6079f`. It is an audit inventory
of those two source files, **not an IDE distribution manifest**. Brickwright's
Code editor is a separate consumer; its build and packaging belong to
[Brickwright](../BRICKWRIGHT.md).

## Platforms

The [SDL target catalog](../scripts/sdl-native-targets.mjs) and
[platform guide](../PLATFORM-SUPPORT.md) define these routes. The package formats
describe the application bundler; a complete IDE package has not been qualified
for each cell.

| Target | Graphical host and application format | IDE-specific evidence or next gate |
| --- | --- | --- |
| `linux-x64` | ELF host; self-extracting application | Fresh local host build; relocated unchanged SDLIDE startup/clean quit; 13 checks for open/edit/save/run/return/quit and independent saved-file reopen/run. File menus, debugger and add-ins remain separate. |
| `linux-arm64` | AArch64 ELF; self-extracting application | Existing native SDL application gate; the new relocated IDE startup/clean-quit test is selected here. Current candidate execution and broader GUI qualification remain separate. |
| `linux-armv7` | ARMv7 hard-float ELF; SDL audio requires NEON | Existing QEMU execution gate also selects the new relocated IDE startup/clean-quit test. Current candidate execution, full GUI and physical-device evidence remain separate. |
| `macos-arm64` | ARM64 Mach-O; `.app.zip` | Appropriate native target for an M1 Mac with ARM64 Node/toolchain. Existing native SDL gate; full IDE execution remains separate. |
| `macos-x64` | Intel Mach-O; `.app.zip` | Existing Intel SDL gate; full IDE execution remains separate. |
| `windows-x64` | x64 PE; self-extracting `.exe` | Existing native Windows SDL gate; full IDE execution remains separate. |
| `windows-arm64` | ARM64 PE; self-extracting `.exe` | Native LLVM-MinGW route and ARM64 SDL gate; full IDE execution remains separate. |
| `web` | Full SDL WASM runtime and an isolated HTML application | Existing graphical runtime/browser gates; no full SDLIDE/TouchIDE browser qualification from these checks. |

Linux/macOS/Windows native host support does not establish a native Android or
iOS IDE package. This repository has no native Android/iOS IDE build recipe.
Browser execution on those devices, actual Safari, signing and store delivery
also need their own evidence. The browser host uses a virtual filesystem and
its supported SYS wrappers; it cannot inherit the native IDE's process/native
library assumptions. See [SDL-WEB.md](../SDL-WEB.md).

## Build the native host

Install the prerequisites in [SDL-BUNDLING.md](../SDL-BUNDLING.md), then run:

```sh
npm run build:sdl:native
```

The default follows the native Node host and writes
`.build/sdl/native/<target>/runtime`. Linux needs matching SDL2, SDL2_ttf and
SDL2_net development/runtime packages, GCC and NASM on x64. macOS and Windows
use the desktop builder with pinned static dependency sources, CMake and Ninja.
The macOS route needs Apple's command-line tools; Windows x64 needs MinGW GCC,
and Windows ARM64 uses the pinned LLVM-MinGW toolchain.

On an M1 Mac, use native ARM64 Node and tools so the default is `macos-arm64`.
An Intel process under emulation selects a different host target. These are
separate architecture builds, not a universal macOS binary.

The public entry also supports the existing Linux-to-Windows cross-builds:

```sh
CRISP_BASIC_TARGET=windows-x64 CC=x86_64-w64-mingw32-gcc npm run build:sdl:native
CRISP_BASIC_TARGET=windows-arm64 CC=/path/to/aarch64-w64-mingw32-clang npm run build:sdl:native
```

The selected toolchain and its required sibling tools must exist. Missing `CC`
and unsupported cross-host requests fail before acquisition. A successful cross
build still needs execution on its Windows target.

## Stage and run the pinned SDLIDE

After building the host, use the versioned
[resource inventory](../ide/resources.lock.json) to create a separate directory:

```sh
ide_target=macos-arm64
CRISP_BASIC_TARGET="$ide_target" npm run build:sdl:native
npm run stage:ide -- --upstream .build/BBCSDL \
  --runtime-pack ".build/sdl/native/$ide_target/runtime" \
  --output ".build/ide/$ide_target"
CRISP_BASIC_TARGET="$ide_target" \
CRISP_BASIC_SDL_RUNTIME_PACK="$PWD/.build/ide/$ide_target" \
  npm run run:sdl -- ".build/ide/$ide_target/examples/tools/SDLIDE.bbc"
```

This POSIX-shell example selects native Apple Silicon. Set `ide_target` to
`linux-x64`, `linux-arm64` or another built native target as appropriate; the
builder's default follows the native Node process. For Windows use PowerShell
for the environment assignments and select `windows-x64` or `windows-arm64`.
The stage's executable is `bbcsdl.exe` on Windows and `bbcsdl` elsewhere.
`CRISP_BASIC_UPSTREAM` may select another checkout for the build; pass that same
checkout explicitly to `stage:ide`.

The output must be a **new directory**. The stager reads immutable Git objects
from the locked commit, verifies each SHA-256/size, and copies only files in the
original runtime receipt and the IDE resource inventory. A partial Git clone
may fetch missing objects through Git. Changed upstream working-tree files are
not used. The runtime pack and source files remain intact; no output replacement
is offered. Missing/corrupt resources, wrong runtime/IDE pins, symlinked runtime
inputs, target path collisions and reserved receipt names are refused.

The manifest contains 27 upstream files: SDLIDE, its two toolbar images,
keywords, core libraries, debugger/default add-in resources, the two default
DejaVu fonts and the BBCSDL licence. It also carries the two fonts' complete
embedded permission notices. The staged receipt includes the manifest digest,
original runtime receipt digest and every new resource hash. The
[third-party notices](../THIRD-PARTY-NOTICES.md#optional-sdlide-resource-stage)
describe their actual licences.

The public runner is `npm run run:sdl -- ...`. Text input keeps the strict
UTF-8-to-Latin-1 preparation contract. Validated tokenized `.bbc` input now goes
to the full native host's original binary loader, preserving literal bytes
and original BASIC record numbers, including zero. Binary inputs above 4 MiB
or paths longer than the host's 255 UTF-8-byte limit fail before launch.
The runner keeps the original `@dir$`, caller working directory, arguments and
batch lifetime. The independent compiler and general bundle/session text
transport are unchanged.

This directory stage does not include the upstream Create Application tool,
other editors/chooser, printing providers, offline help or arbitrary user
add-ins/fonts. Debugger and add-in files are present for separate interaction
qualification; their presence alone does not establish those workflows.
The unchanged chooser selects FreeSans, so it remains separate from the
DejaVu-based SDLIDE stage. Its direct-runner transport repair has its own
unchanged-source screenshot and byte/error-record regressions.

## Remaining standalone IDE package work

A complete IDE `.app.zip` or self-extracting executable is still a separate
step. The general `crispbasic bundle --profile sdl` command preserves its
existing application contract; it does not yet turn this stage into a supported
whole-IDE package.

Two concrete contracts must be repaired together:

- **Entrypoint identity:** generic launchers use `program/main.bas`. Unmodified
  SDLIDE parses its arguments around the literal `SDLIDE.bbc` filename. A
  complete package must preserve its logical filename and arguments.
- **macOS resource layout and child programs:** current apps place `lib/`
  beside the executable but other runtime resources under `Resources/runtime`.
  SDLIDE uses both `@lib$+"../examples/..."` and `@lib$+"../bbcsdl"`. A corrected
  layout must satisfy both paths and native strict signing, archive and
  relocation checks. Moving all data under `Contents/MacOS` was tried as an
  archive-layout probe, then reverted because it is not a qualified signing/
  distribution solution. Its original failure and exploratory patch remain in
  the [follow-through evidence](../validation/ide-directory-followthrough-20261203/README.md).

The original upstream Create Application tool also assumes different dynamic
libraries/frameworks and template downloads. It needs its own integration;
shipping an incompatible menu helper would not establish a working package.
Versioned releases, credentialed signing/notarization and complete interaction
coverage on each OS remain Priority 19/20 acceptance work.

## What the real build and run exposed

The [earlier December 3 evidence](https://github.com/CrispStrobe/crispbasic/tree/5d526889e163ea1c1f049a817dc59b22a51220a8/validation/ide-build-audit-20261203)
records the unchanged IDE blobs, compiler attempts, fresh Linux build, screen
capture and execution probes. The local SDLIDE `-r` probe printed its child
program's marker and displayed the editor afterward. The bounded observation
ended at its timeout with the editor still running; it is not a successful
clean-exit or complete mouse/keyboard/file-menu test.

The [directory continuation](../validation/ide-directory-followthrough-20261203/README.md)
adds fresh Linux x64 builds, a relocated resource-stage test, and a real
interaction verifier. Its 13 checks use public SDL keyboard/text/quit events
against the unchanged editor. Ctrl+S must save independently specified exact
bytes; F9 must produce exact file/stdout markers and a separately observed
child exit code zero; the parent must render afterward, quit normally and
write preferences. A second invocation without the event helper reopens and
runs the saved file with the original `-r -a` options. All 13 checks passed
with the fresh diagnostic runtime; screenshots and process streams are kept.

Reproduce that bounded Linux x64 interaction check after staging:

```sh
node scripts/verify-ide-linux.mjs \
  --runtime-pack "$PWD/.build/ide/linux-x64" \
  --sdl-include /usr/include/SDL2 \
  --output .build/ide-interaction-linux-x64
```

The output directory must be new. This diagnostic needs a C compiler and SDL2
headers; its test-only `LD_PRELOAD` helper is restricted to the exact editor
and generated child paths. It does not modify BASIC or production runtime
code. It is not a macOS/Windows or full-menu qualification. Two retained harness
failures established the editor's exact save formatting and the need to wait
between injected events; neither is presented as an interpreter repair.
Independent review also reproduced and repaired a verifier-only process cleanup
hang. Stream completion is now bounded, surviving descendants are cleaned up,
and the final verifier again passes all 13 checks on the fresh runtime.

The native resource test is separate: `npm run test:ide:stage-native` checks
relocation, isolated user/temp paths, unchanged SDLIDE startup and original
`-a` clean quit. It is included in the existing Linux x64/ARM64/ARMv7 SDL jobs,
whose receipts are uploaded with the runtime artifacts. macOS/Windows skip
that test explicitly until their OS-profile isolation is qualified.

Four production gaps were repaired across the two continuations:

- The direct SDL runner previously decoded every file as UTF-8. #76 repaired
  file selection; the next continuation preserves validated binary bytes
  through the native loader instead of routing them through strict text.
  This fixes the unchanged chooser's C1-byte failure without changing the
  independent compiler's tokenized-input boundary.
- The public native builder selected its implementation solely from the host
  OS, blocking Linux-to-Windows targets already supported by the desktop
  builder. It now routes by the selected SDL target; bundle help also exposes
  the existing desktop architectures and correct package lifetimes.
- SDL child processes inherited the parent's startup overrides and could run
  the parent source again. The native host now consumes those overrides after
  loading the source/path/cwd and retains batch behavior in process-local
  state. The real child-source, cwd and exit-status regression passes, along
  with ordinary and trapped parent `END` checks. These tests are required in
  the existing native SDL platform jobs.
- The new resource stager initially reserved only the exact `runtime.json`
  spelling. Review reproduced case aliases and directory-prefix collisions
  when preparing Windows/macOS packs on Linux. Target-normalized receipt
  names are now refused before publication, with the original failures kept.

The executor initially lacked Linux SDL development headers. Its diagnostic
prefix combined exact pinned public headers with authenticated CI shared
libraries. An initial build exposed the absence of a generated Linux
`SDL_config.h`; running the pinned configure script supplied the actual libc
and stdio declarations. The resulting fresh build and runtime tests pass.
The receipt preserves this environment failure and the distinct header/runtime
versions; it does not claim identical-source dependency qualification or
replace the normal platform builds.

## Independent compiler boundary

Reproduce the unchanged-source audit after acquiring the pinned BBCSDL tree:

```sh
npm run --silent audit:ide -- --upstream .build/BBCSDL > .build/ide-audit.json
```

The [audit script](../scripts/audit-ide.mjs) verifies each locked binary's size
and SHA-256, decodes it outside the independent compiler, and attempts C
generation for all 35 catalog targets plus native `binary64`: **72 attempts,
72 refusals, no emitted C**. Native probes enable the existing file-I/O and
graphics opt-ins. Both IDEs pass interpreter source preparation.

| Unchanged program | First compiler refusal |
| --- | --- |
| SDLIDE | `unsupported-syntax`, physical line 4882, column 52: the `%` in the numeric-named structure field declaration `DIM pal{0%(15)}`. |
| TouchIDE | `unsupported-continuation`, physical line 397, column 64: its continued `ON CLOSE LOCAL IF ...` handler is outside the compiled continuation subset. |

These are first diagnostics, not a complete list of missing language/runtime
features. Fixing either first refusal does not establish whole-IDE compilation.
Further work must preserve the originals and qualify their event handling,
library/native interfaces, memory operations and program-launch behavior in
bounded slices. The compact MCU/retro profiles retain their existing resource
and language limits. Full IDE browser and additional native-platform execution,
complete application assets, signing and durable releases remain independent
delivery gates in [PLAN.md](../PLAN.md).
