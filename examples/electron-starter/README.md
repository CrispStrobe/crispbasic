# Electron-inspired starter programs

New, readable BBC BASIC programs covering the eighteen currently identified
activities from the Acorn Electron Introductory Cassette. Source, instructions,
geometry and sound choices in this directory are newly authored under
[BSD-3-Clause](../../LICENSE). See [provenance](PROVENANCE.md) and the
[coverage manifest](manifest.json).

## Run

Build the full SDL runtime once, then start the launcher or an individual file
from the repository root:

```sh
npm run build:sdl:native
npm run run:sdl -- examples/electron-starter/intro.bas
npm run run:sdl -- examples/electron-starter/clock.bas
npm run run:sdl -- examples/electron-starter/sketch.bas
npm run run:sdl -- examples/electron-starter/piano.bas
npm run run:sdl -- examples/electron-starter/marslander.bas
```

The full SDL host supplies a window, graphics, keyboard and sound. The ordinary
headless CLI is used to test program logic; it is not the interactive graphics
host. Each program explains its controls. Use Q to exit (for line-input programs,
enter Q at the command prompt). The launcher loads a selected file; relaunch
INTRO to choose another activity after exiting.

## Coverage

The manifest maps historical activity names to independently written files.
The main group contains INTRO, KEYBOARD, SKETCH, PIANO, DODGEMS, BIORHYTHMS,
CLOCK, GOMOKU, MESSAGE, PATTERNS, MARSLANDER, BUGZAP, ISLAND and PLANETS.
The book group contains GREETER, RIVERGAME, TURTLE and SOLVER.

Acorn advertised nineteen programs. Eighteen names have been established from
descriptive sources; the remaining count is unresolved. This directory must
not be described as a verified byte-for-byte cassette replacement.

BIORHYTHMS is presented as a historical mathematics exercise, with no health
prediction. Other new design choices and rules are specified in
[graphics](specs/graphics.md), [games](specs/games.md), and
[teaching activities](specs/teaching.md).

## Qualification

Native logic and full SDL execution are separate checks. Modern SDL support
does not imply support on an original 32 KB Electron, CrispBASIC Compact, every
compiler backend, or Brickwright's currently pinned package. Original hardware,
cassette packaging and consumer adoption remain explicit roadmap tasks.

Commands and actual results are recorded here when qualification completes.
