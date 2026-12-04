# Unchanged SDLIDE and TouchIDE, compiled to C, built and driven (macOS arm64)

This record covers the locked originals (BBCSDL `6c302988`, `ide/upstream.lock.json`)
on the only route that emits C, native `native-bbcsdl` with file I/O and native
graphics. They are compiled, linked, launched against the pinned BBCSDL renderer
and driven through start-up, file loading and program launch. The same steps run in
the pinned BBCSDL interpreter as the reference.

Host: macOS 26.2 arm64, Apple clang 17.0.0. The machine was heavily loaded
throughout (load average 10–15), which matters for the timing notes below.

## Audit at head

`node scripts/audit-ide.mjs` ([receipts/ide-audit.json](receipts/ide-audit.json)):
74 attempts, **2 emitted C, 72 refused**.

| IDE | Emitted (native, native-bbcsdl) | Other 36 routes |
| --- | --- | --- |
| SDLIDE | 11,111,296 bytes, sha256 `cef02c1a…` | `unsupported-memory-profile` at 17:1 (`HIMEM = PAGE + &1000000`): each compact, board, WASM and `lx*` target has no hosted memory profile 1, and binary64 has no exact address contract |
| TouchIDE | 4,091,867 bytes, sha256 `f86ef9f8…` | `unsupported-sys-call` at 9:4 (`SYS("SDL_IsChromebook")`): no native SDL SYS provider; binary64 cannot hold native addresses |

## Build

[build-ide.mjs](build-ide.mjs) reads the locked blobs from git and checks their hashes.
It compiles with the locked libraries (`compileSource`, as the audit does) and links
with the same `cc` command as `buildCompiledC` for native targets. Receipt:
[receipts/build.json](receipts/build.json). (The CLI refuses tokenized `.bbc`
input, so this probe calls the compiler API.)

| IDE | C generation | `cc -std=c99 -Os … -Wl,-dead_strip` | Warnings | Binary |
| --- | --- | --- | --- | --- |
| SDLIDE | 1.1–3.3 s | 30.3 s (lighter load) / 71.7 s (final head, load ~10) | 0 | 2,466,232 bytes, Mach-O arm64, sha256 `4d3f3e98…` |
| TouchIDE | 0.4–1.2 s | 14.3 s / 33.4 s | 0 | 898,280 bytes, Mach-O arm64, sha256 `e06b1e06…` |

## Runtime pack

The renderer is the pinned BBCSDL pack (`build:sdl:native`) with the opt-in
reference font layer: `npm run stage:sdl-fonts -- --upstream .build/BBCSDL
--runtime-pack .build/sdl/native/macos-arm64/runtime --output …/runtime-fonts`.
Without it, both IDEs stop on `*FONT` with error 246, No such font. A reference
installation without its `lib/` fonts does the same. The layer adds the nine pinned
`lib/` fonts, hash-locked in `sdl/reference-fonts.lock.json`, and their embedded
notices. Because FreeFont and Unifont are copyleft, it is opt-in (see
THIRD-PARTY-NOTICES.md).

## How the runs were driven

- [drive.mjs](drive.mjs) runs the compiled exe with `runCompiledNativeGraphics`
  and the native SDL provider, using `SDL_RENDER_DRIVER=software`. With OpenGL,
  an occluded window blocks in `Cocoa_GL_SwapWindow`. The driver logs every
  request to `requests.jsonl`. When asked, it injects a renderer-side `*SCREENSAVE`
  (operation 40) before the program's next request; that is how the compiled
  screenshots were taken.
- [wininput.swift](wininput.swift) posts key events to one process
  (`CGEventPostToPid`), so the user's focus is untouched. [session.sh](session.sh)
  is the per-IDE step list. Mouse clicks cannot be posted this way, so
  touch and mouse paths were not exercised.
- Reference: the pinned `bbcsdl` beside the full pinned `lib/`, the layout that
  the upstream macOS makefile installs. It ran the original `.bbc`, with window
  screenshots taken with `screencapture -l`.
- [fixtures/hello.bbc.bin](fixtures/hello.bbc.bin), copied into each run as
  `hello.bbc`, is a tokenized test program written by
  [make-hello.mjs](make-hello.mjs). It prints, draws a filled circle, writes
  `chained.txt` with `@dir$`, saves `chained.bmp` with `*SCREENSAVE`, waits 3 s
  and ends with `QUIT 7`.

## TouchIDE

Compiled (final head; [steps](receipts/touchide-compiled-steps.log),
[summary](receipts/touchide-compiled-summary.json), [shots](shots/touchide-compiled)).
Every step works: start-up, the file list (`..`, `@lib$`, `@usr$`, `hello.bbc`),
arrow selection, the Tab file menu (Open/Edit/Delete/Rename/Copy/Cut), and Edit
with the syntax-coloured listing of the tokenized file. Escape returns to the list.
Return then CHAINs the program (operation 80): the chained program exits 7 and
writes `chained.txt` = `chained <dir>/`. That run made 2,918 requests in 37 s.

The reference ([shots](shots/touchide-reference),
[steps](receipts/touchide-reference-steps.log)) runs the same flow, with the same
screens and exit 7.

Comparison:

- **`chained.bmp`** is byte-identical across all five runs (sha256 `a549acab…`,
  [receipts/chained-bmp-sha256.txt](receipts/chained-bmp-sha256.txt)): TouchIDE
  compiled and reference, SDLIDE compiled (twice) and reference.
- **Start-up VDU stream** (same directory contents, `CRISP_BASIC_VDU_STDOUT=1`;
  [streams/](streams)): the compiled 1,310 bytes are an exact prefix of the
  reference's 7,911 bytes. Both share the head and every redraw-frame body. Only
  the number of redraws differs (6 compiled, 47 reference): FNmenu redraws on
  every loop pass during its first 300 cs, and a compiled pass is slower (each
  INKEY/MOUSE is a renderer round trip).
- `05-back.png` (compiled) is a frame caught mid-redraw: the injected
  `*SCREENSAVE` fires at the program's next request, which here fell while the
  list was being drawn. The program carried on normally.

## SDLIDE

Compiled (final head; [steps](receipts/sdlide-compiled-steps.log),
[summary](receipts/sdlide-compiled-summary.json), [shots](shots/sdlide-compiled)),
started with `-t <path>/hello.bbc`:

- the main window is drawn with its menus, toolbar, status bar ("SDLIDE version
  1.44a"), DejaVu fonts, and the loaded file syntax-coloured;
- F9 runs PROCrun, which issues
  `*RUN "<app>/Contents/Resources/lib/../bbcsdl" "<tmp>/hello.bbc" ;` (operation 40).
  The child interpreter runs the program, writing `chained.txt` and the identical
  `chained.bmp` in the program's directory;
- Cmd+Q goes through ON CLOSE; the file is unchanged, so SDLIDE quits with
  exit 0. The run made 7,157 requests in 44 s.

Reference ([shots](shots/sdlide-reference)): the same window and listing. The F9
event posted to the directly launched interpreter opened the Edit menu instead (a
key-injection artefact; the compiled renderer received it as F9). Run → Run
Program via the keyboard menu gave the same child run, with the same
`chained.txt` and `chained.bmp`.

## Bugs found and fixed (commits on `work/ide-e2e-20261204`)

1. **`*DIR` refused at run time** (TouchIDE's directory scan, line 279). It is now
   a native port of the reference `DIRCMD`: same `*.bbc` default, `wild()`
   matching, header and 20-column layout, printed by the program itself through
   its own COUNT and WIDTH. It is refused on WASM and without file I/O. Six parity
   cases against the native console reference are in
   `tests/compiler-os-command-native.test.mjs`. (8b3b7a8)
2. **`*FONT` error 246**: fixed with the opt-in reference font layer, its lock and
   tests (`tests/sdl-reference-fonts.test.mjs`). (8b3b7a8, 82e9bfc)
3. **SDLIDE `*RUN @lib$+"../bbcsdl"` had no target.** Every macOS SDL app now
   carries `Resources/bbcsdl -> ../MacOS/bbcsdl`; before, only the IDE app did.
   The renderer app also always has `Resources/lib/`, as every installation does.
   The parity test in `tests/compiled-native-sdl-chain.test.mjs` runs SDLIDE's
   exact form against an installed BBCSDL. (e3c412d)
4. **Compiled SDLIDE livelocked in nested ON TIME handlers.** SDLIDE sets
   `*TIMER 100`, and its handler makes about 8 requests plus event polls. At
   10–15 ms per renderer round trip, the next tick arrived before the handler
   returned, so handlers nested without end and the main loop never ran. The
   symptoms were no keyboard response and no file load (`sample` showed the
   recursion). The dispatcher no longer yields for 2 cs after a request, then
   uses `WAIT 0` for 50 cs before falling back to `WAIT 1`. The provider polls the
   reply every 1 ms for the first 50 ms. The median round trip in SDLIDE is now
   3 ms (p90 11 ms under load), and the main loop, F9 and Cmd+Q all work.
   (e3c412d)

## What still differs or is not covered

- **Event timing under request-heavy handlers.** A compiled round trip costs
  about 2–16 ms on this machine, against microseconds in the interpreter.
  `cb_event_point` also polls the host (operation 24) at most once per
  centisecond, which adds a round trip per statement when requests are slow. A
  handler making a dozen (even six) POINT reads per 100 ms tick therefore still
  nests and starves the main loop under this load, where the reference does not.
  SDLIDE's own handler fits. A real fix needs the reply to carry an
  "event pending" flag (an ABI change), so the host is polled only when
  something is queued. The timing case was not added as a test because it is
  load-dependent.
- **Start-up time.** Compiled SDLIDE reaches its main loop in about 18 s, against
  about 1 s for the reference. That is about 860 start-up round trips
  (operation 41 host text, operation 22 SYS); this is speed, not behaviour.
- **SDLIDE keyword database.** `@lib$+"../examples/keywords.txt"` is absent from
  the renderer layout (only `lib/` is lifted into `Resources/`), so
  keyword tooltips have no data. The interpreter-backed IDE app ships
  `Resources/examples/`.
- **Not exercised:** mouse and touch input (not injectable), the debugger,
  profiler, menus beyond Run, add-ins, and saving. Nothing ran on Linux or
  Windows; the renderer's `@lib$` layout there was not checked.
- `*DIR` does not poll Escape between entries (documented boundary).

## Reproduce

```sh
npm ci                                   # PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
npm run build:sdl:native
npm run stage:sdl-fonts -- --upstream .build/BBCSDL \
  --runtime-pack .build/sdl/native/macos-arm64/runtime \
  --output .build/sdl/native/macos-arm64/runtime-fonts
node validation/ide-e2e-20261204/build-ide.mjs OUT
swiftc -O validation/ide-e2e-20261204/wininput.swift -o OUT/wininput
node validation/ide-e2e-20261204/drive.mjs --exe OUT/touchide --cwd DIR --out RUN \
  --pack .build/sdl/native/macos-arm64/runtime-fonts &
DRIVE_OUT=RUN WININPUT=OUT/wininput \
  validation/ide-e2e-20261204/session.sh compiled touchide SHOTS PIDFILE
```

`PIDFILE` holds the pid of the renderer's `bbcsdl`, the child of
`RUN/renderer.pid`. For SDLIDE, add `--arg=-t --arg=<file>` and use the `sdlide`
steps.
