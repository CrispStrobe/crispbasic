# Electron-inspired starter programs

Eighteen new BBC BASIC programs cover the activities currently identified from
the Acorn Electron Introductory Cassette. The source, instructions, geometry
and sound choices are independently authored under BSD-3-Clause. Read the
[provenance record](PROVENANCE.md) and [coverage manifest](manifest.json).

## Run the collection

From a CrispBASIC checkout, install the [host build tools](https://github.com/CrispStrobe/crispbasic/blob/main/PORTABILITY.md)
and Node.js 22 or later. Build the two runtimes once, then generate the package:

```sh
npm run build:native
npm run build:sdl:native
npm run package:electron-starter
node .build/electron-starter/run.mjs
```

The native console runtime supplies the tokenizer. The full SDL runtime opens
the interactive window and supplies graphics, keyboard input and sound. At the
welcome screen, press a key; enter a number and press Return at the menu.
N and Return show the other page. Q exits. Each activity explains its controls.
After an activity exits, run the launcher again to choose another.

To start one activity directly:

```sh
node .build/electron-starter/run.mjs clock
node .build/electron-starter/run.mjs sketch
node .build/electron-starter/run.mjs piano
node .build/electron-starter/run.mjs marslander
```

Each generated `.bbc` has its readable `.bas` beside it. Edit the sources under
`examples/electron-starter/` and rerun `npm run package:electron-starter` to
update the package. Individual source files also run through
`npm run run:sdl -- examples/electron-starter/clock.bas`; INTRO needs the
packaged `.bbc` companions for its menu choices.

The package may be moved, including to a directory with spaces. Point
`CRISP_BASIC_ROOT` at a CrispBASIC checkout with its full SDL runtime built:

```sh
CRISP_BASIC_ROOT=/path/to/crispbasic node /path/to/collection/run.mjs
```

This package contains programs and source, not a standalone runtime or a tape
image. It includes the source specifications, provenance, BSD licence and a
SHA-256 inventory. The builder requires every generated program to decode
exactly to the prepared original source, including numeric line references.
Repeated builds with the same inputs and tokenizer produce identical package
bytes and file metadata. Existing output is replaced only when it bears this
packager's own manifest.

## Activities

| Historical activity | Newly written implementation |
| --- | --- |
| INTRO | Animated welcome and two-page launcher for the whole collection. |
| KEYBOARD | Key display and a short typing exercise with accuracy feedback. |
| SKETCH | Bounded drawing canvas, movable cursor, pen toggle and selectable ink. |
| PIANO | One-octave keyboard, highlighted notes and synthesized sound. |
| DODGEMS | Grid-driving game with collectibles and moving hazards. |
| BIORHYTHMS | Gregorian date validation and three illustrative sine curves. |
| CLOCK | Settable analogue and digital clock with rollover handling. |
| GOMOKU | Five-in-a-row board game against a simple computer opponent. |
| MESSAGE | A newly written explanation of cassette sides and this collection. |
| PATTERNS | Procedural geometric patterns with regeneration controls. |
| MARSLANDER | Tilt, thrust, fuel and touchdown rules on newly designed terrain. |
| BUGZAP | A small keyboard-controlled shooting game with new geometry. |
| ISLAND | Animated coastal scene with hills, trees, a boat and waves. |
| PLANETS | Invented orbit-and-depth illustration with occlusion. |
| GREETER | A scripted greeting and response toy. |
| RIVERGAME | Farmer, fox, chick and grain crossing puzzle. |
| TURTLE | Drawing commands, pen-up motion, heading and a retained picture. |
| SOLVER | Editable maze with a finite shortest-route search. |

BIORHYTHMS explicitly treats its curves as a historical mathematics exercise;
it makes no health prediction. The PLANETS bodies, sizes and speeds are
illustrative. The implementation rules are recorded in the
[graphics](specs/graphics.md), [games](specs/games.md), and
[teaching](specs/teaching.md) specifications.

Acorn advertised nineteen programs. Eighteen names have been established from
descriptive sources; the remaining count is unresolved. The manifest preserves
that discrepancy without inventing another title or claiming an exact cassette
directory.

## Qualification

On 9 December 2026, the collection was exercised on Linux x64 using CrispBASIC's
pinned native and full BBCSDL runtimes:

- Source checks cover the manifest, all eighteen sources and their specifications.
- Native tests call the actual BASIC procedures: game rules and restarts, date
  boundaries, clock rollover, drawing state, a complete river crossing,
  finite maze search and bounded turtle storage.
- Full SDL tests run every actual interactive entry point with input and exit;
  graphics checks read back fourteen populated frames, and the audio test
  records changing piano samples from the SDL mixer.
- Packaging checks cover exact source round trips, numeric line references,
  direct binary CHAIN loading, integrity hashes, reproducible output and
  preservation of an existing package after a failed build.
- Launcher checks start the generated INTRO and its first four companions from
  a relocated directory with spaces, and check recovery from a missing file.
- Screenshot review checked welcome/menu pages, games, clocks, drawings, charts
  and puzzles. It found and corrected text clipping, turtle cursor trails and
  obscured maze markers beyond what the state tests detected.

Reproduce the checks after building both runtimes:

```sh
npm run test:electron-starter
npm run test:electron-starter:sdl
npm run test:electron-starter:launcher
```

The source checks also run in `npm test`; logic and packaging checks in
`npm run test:native`; and SDL checks in `npm run test:bundle:sdl-native`.
The selected Linux x64/ARM64 SDL CI jobs additionally exercise the generated
launcher. A local Linux x64 result does not itself qualify the other CI hosts.

The programs target modern full BBCSDL. They use modern language and graphics
features and have not been qualified for BBC BASIC II, an original 32 KB
Electron, CrispBASIC Compact, the independent compiler, or the browser host.
Original hardware and cassette-image work, the unresolved historical count,
and Brickwright adoption remain in [PLAN.md](https://github.com/CrispStrobe/crispbasic/blob/main/PLAN.md).

The package contains no Acorn ROMs, extracted fonts, historical screens, music
or cassette binaries. Runtime fonts and synthesis remain subject to the
runtime's own notices; this collection's licence does not relicense them.
