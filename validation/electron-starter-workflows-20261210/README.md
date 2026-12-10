# From the Electron cassette to the CrispBASIC starter

On 10 December 2026 we ran the English Introductory Cassette in emulation,
then tested independently written BBC BASIC activities under full BBCSDL on
Linux x64. The [workflow comparison](../../examples/electron-starter/WORKFLOWS.md)
distinguishes observed interactions from design choices.

![Eight scenes rendered by our own BASIC programs](preview.png)

## Check the modern collection

From the repository root with Node 22+ and the [host build tools](../../PORTABILITY.md)
installed, use the following commands.

```sh
npm run build:native
npm run build:sdl:native
npm run package:electron-starter
npm run test:electron-starter
npm run test:electron-starter:sdl
npm run test:electron-starter:launcher
node .build/electron-starter/run.mjs
```

Use **G** at the welcome screen. Enter **T**, then `12`, `34`, `56` with Return
after each field. Press Space for the first card and again to launch. **Q**
finishes an activity, followed by Return at typing prompts. Check that the
next card offers a replay, the clock has advanced when you reach it, the tape
can be flipped in MESSAGE, and the closing BYE page returns you to the
browser. The separate **B** + Return tour covers the book activities.

The [launcher tests](../../tests/electron-starter-launch.test.mjs) drive the
relocated, tokenized programs, including a single uninterrupted tour through
all fourteen stops following INTRO. A second end-to-end test teaches GREETER a
phrase, lands the chicken, follows a route with the original Turtle command
spellings and walks in SOLVER. The SDL tests use scripted input at
actual entry points, frame checks and piano audio samples. Native tests call
the same BASIC state procedures. These test sets overlap.

### Local results on Linux x64

| Check | Result |
| --- | --- |
| Starter source, native behaviour, packaging and standalone C emission for the Brickwright WASM application target | 170 passed |
| Interactive full BBCSDL | 69 passed |
| Relocated launcher | 20 passed |
| Repository `npm test` | 535 passed, 2 macOS-only checks skipped |
| Repository `npm run test:native` | 222 passed |
| `node scripts/audit-corpus.mjs --static` | 128 prepared, 340 emitted, 172 precise expected refusals, 0 failures |
| `node --test tests/corpus-audit.test.mjs` | 5 passed |

The native suite includes starter tests. The compiler census checks four
profiles, excluding execution. All eighteen standalone sources also pass
the separate `wasm32-brickwright` emission gate. INTRO needs the packaged
companions. No physical-device or browser result is inferred.

### Capture the new screens

To reproduce the [gallery](screenshots/) run
`node validation/electron-starter-workflows-20261210/capture.mjs` with
Python 3 and Pillow available. [Capture metadata](screenshots.json) records
the runtime, its upstream revision, tools, source hashes and frame hashes.
The script sets up representative scenes with BASIC procedure calls and
reads the rendered framebuffer. It uses a software renderer and dummy audio.
Two successive captures gave matching metadata with this build. The gallery
illustrates individual states. The launcher tests establish navigation.

## Repeat the historical observations separately

This step is optional. The build and tests above require no historical media.
The [observation runner](observe.cjs) executes trusted local emulator code in
its Node process. It has no downloader. Supply your own authorised inputs.

- Use a clean LF checkout of [dmcoles/elkjs at ff123355](https://github.com/dmcoles/elkjs/tree/ff123355407f79a91f808e31222dcca5d51ea87f)
  with the matching `os.rom` and `basic.rom` at its root. The runner checks
  the JS inputs together and each ROM separately before execution.
- The English `Intro_E.uef` image is 58,802 bytes, SHA-1
  `3e6773570d60b9e465ea1bcb66b995e00ebcf116`. See the
  [archive catalogue](https://www.stairwaytohell.com/electron/other.html)
  and [MAME Electron cassette list](https://github.com/mamedev/mame/blob/master/hash/electron_cass.xml).
  The exact compressed image SHA-256 is in [frames.json](frames.json).

```sh
v=validation/electron-starter-workflows-20261210
node "$v/observe.cjs" /path/to/elkjs /path/to/Intro_E.uef .build/electron-observation
cmp "$v/frames.json" .build/electron-observation/frames.json
```

Each case boots a fresh machine, skips forward using the tape transport,
enters `CHAIN""` and supplies timed keystrokes. In the case table, numbers
advance the emulated display, arrays hold key codes, strings type text and
`!` records the current 640 × 512 RGBA display. For example, the BIORHYTHMS
case enters day, month and year twice, then continues from the elapsed-day
screen with Space. The independent calculation and the displayed result agree
on 2,952 days. The TURTLE case reaches (6,4) facing east, lifts the pen,
turns north and advances to (6,7), then lowers it and leaves marks up to (6,9).
SOLVER loads its first maze, tests a wall and reloads before going around it
to reach the finish at (6,14) facing west. The runner observes the canvas, without reading the program
listing, disassembling the image or inspecting guest variables.

Both runs returned identical SHA-256 values for **57 capture points across
19 starting positions**. Matching hashes demonstrate repeatability of those
specific frames. A fixed wait can land on a loading screen or partway through
a redraw. In particular the ISLAND and PLANETS samples in this script are
partial. We also checked the running displays separately using a headless
build of [Elkulator](https://github.com/stardot/elkulator/tree/6cab45aba68fc3d3bdaea4c28b5de4de0307e00e)
with accelerated loading and sound disabled. That supplemental observation
is outside the hash replay. No historical screenshots, emulator, tape, ROM,
font or music data are included here.

Historical timing, score formulas, game AI and the complete book command set remain
open to further investigation. This exercise establishes neither a specific
physical tape pressing nor compatibility of the new programs with BBC BASIC II
on a 32 KB Electron. Browser and Brickwright execution are separate checks.
