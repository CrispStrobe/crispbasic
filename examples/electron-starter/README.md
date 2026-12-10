# Electron-inspired starter programs

Eighteen independently written BBC BASIC activities: games, drawing and music
tools, animated demonstrations and keyboard lessons. Browse with the arrow
keys, read an activity card, then play, draw, compose or explore a puzzle.
Quit an activity to return to the same selection and continue your session.

![Current SDL screens](https://raw.githubusercontent.com/CrispStrobe/crispbasic/5d1a7848438ccc736d338f9b48a8e694724b0eaa/validation/electron-starter-polish-20261210/preview.png)

These are BSD-3-Clause implementations inspired by the Acorn Electron
Introductory Cassette. The code, instructions, geometry and sounds are newly
authored. They remain adaptations rather than verified reproductions of every
historical screen or rule. [Authorship](PROVENANCE.md) ·
[Observed differences and current status](VISUAL-REVIEW.md) ·
[Qualification](https://github.com/CrispStrobe/crispbasic/blob/5d1a7848438ccc736d338f9b48a8e694724b0eaa/validation/electron-starter-polish-20261210/README.md)

## Start here

Use Node.js 22 or later and the [host build tools](https://github.com/CrispStrobe/crispbasic/blob/5d1a7848438ccc736d338f9b48a8e694724b0eaa/PORTABILITY.md).
From the repository root, build both runtimes once and generate the collection:

```sh
npm run build:native
npm run build:sdl:native
npm run package:electron-starter
node .build/electron-starter/run.mjs
```

The native console runtime supplies the tokenizer. Full BBCSDL supplies the
interactive window, graphics, keyboard and sound.

At the welcome screen, press a key. **Up/down** selects an activity;
**left/right** changes page; **Return** starts the selection. **Tab** opens its
card with controls and a small challenge. Return or Space starts it from that
card; another key returns to browsing.

You can also type a **number or complete name**, such as `piano`, followed by
Return. Names ignore case and work from either page. `?piano` or `?3` opens its
card; **H** shows a suggested first tour, **N/P** changes page, **D** repeats the
welcome and **T** sets the shared clock using `HH:MM:SS`. Typed commands need
Return. **Q returns from the standalone activities to the selected menu entry;
Q at the menu or welcome exits the collection.**

Start a standalone activity directly:

```sh
node .build/electron-starter/run.mjs piano
node .build/electron-starter/run.mjs gomoku
node .build/electron-starter/run.mjs marslander
```

Discover activities without starting a runtime:

```sh
node .build/electron-starter/run.mjs --list
node .build/electron-starter/run.mjs --info turtle
node .build/electron-starter/run.mjs --help
```

Direct names ignore case and accept an optional `.bas` or `.bbc` suffix.
Direct launches end at the host when you quit. Canonical source files also run
without packaging:

```sh
npm run run:sdl -- examples/electron-starter/sketch.bas
```

INTRO itself needs its generated menu companions. The package can be moved,
including to a path containing spaces. If it is outside the checkout, set the
runtime location:

```sh
CRISP_BASIC_ROOT=/path/to/crispbasic node /path/to/collection/run.mjs
```

The collection includes source and tokenized programs; it does not include a
standalone runtime or an original-Electron tape image.

## What to explore

| Activity | What it offers | Main controls |
| --- | --- | --- |
| **INTRO** | Keyboard browsing, activity cards and challenges, launch by name, remembered selection and shared clock. | Arrows select; Return play; Tab info; typed name/number or H/N/P/D/T/Q + Return. |
| **KEYBOARD** | Three lessons: find keys, match letter case, type a sentence. A drawn key guide highlights the next key; results show accuracy, mistakes and typing speed. | 1/2/3 select; Space starts/continues; R repeats; Tab returns to lessons. |
| **SKETCH** | Three inks, pen-up travel, adjustable steps and 512 retained strokes with undo/redo. | WASD/arrows move; P pen; 1/2/3 ink; +/- step; U undo; Y redo; C clear. |
| **PIANO** | Five starting octaves, 24 note/rest slots, adjustable tempo, score editing and playback highlighting. | A W S E D F T G Y H U J K play; [ / ] octave; Space rest; +/- tempo; Z/Backspace delete last; N printing; P playback; C clear. |
| **DODGEMS** | Collect every dot while avoiding a rival. Choose speed, pause, complete boards and keep a session best. Starts paused so you can read the controls. | WASD/arrows steer; 1–9 or +/- speed; P/Space pause; R restart. |
| **BIORHYTHMS** | Gregorian date validation and three illustrative sine curves. A mathematics exercise, with no health-prediction claim. | Enter dates; R repeat. |
| **CLOCK** | Analogue and digital views with elapsed-time and midnight handling. Reuses time set in INTRO while other activities run. | R sets a new time. |
| **GOMOKU** | A 19 × 19 cell board, red/white counters, choice of first player, tactical opponent and a flashing winning line. | Choose first player as labelled; WASD/arrows move; Space/Return place; R rematch; F choose starter again. |
| **MESSAGE** | An original explanation of cassette sides and the modern collection. | Key to continue. |
| **PATTERNS** | Bounded eightfold geometric designs. | N new pattern; R reseed. |
| **MARSLANDER** | Fuel gauge, altitude, drift, landing-speed feedback and pad guidance. Make deliveries, refuel, fly on and learn from specific crash messages. | Y/X or A/D tilt; Space/W thrust; 0 level hull; N take off; H guide; P pause; R restart. |
| **BUGZAP** | Swept-collision beam, three speeds, consecutive-hit bonuses, hit effects, accuracy and best score. | Z/X or A/D move; Space/W fire; 1/2/3 speed and restart; H guide; P pause; R restart. |
| **ISLAND** | A compact palm island, cyan sky and dark-blue sea that changes with time. | P pause; T add wind; B show/hide the optional boat. |
| **PLANETS** | Rotating wire spheres plus an orbit view with correctly ordered overlap. Sizes and speeds are illustrative. | V view; P pause; +/- speed; R reset animation. |
| **GREETER** | A scripted conversation toy with a remembered name and greeting style. | Follow its numbered/letter choices. |
| **RIVERGAME** | Drawn characters, optional next-move hints, crossing history and undo, including after a loss. | 0 empty boat; F/C/G cargo; U undo; H hint; R restart. |
| **TURTLE** | A small drawing language: aliases, semicolon sequences, repeat blocks, three inks, recipes and whole-command undo. | F/B distance; L/R angle; U/D pen; INK 1/2/3; REPEAT; SQUARE/STAR/SPIRAL; HOME; Z undo; C clear; H help. |
| **SOLVER** | Three editable mazes; watch the search frontier, pause it and inspect one cell at a time. | WASD/arrows move; Space wall; B/E endpoints; P run/pause; N step; X stop; 1/2/3 layout; C clear; R reset. |

**Q exits every activity.** For TURTLE and line-entry prompts, press Return too.
For games, high scores last for the current activity run, including its
restarts; they are not saved to disk. Piano uses an even eighth-note grid at the
selected tempo; it does not record keystroke timing. Sketch and Turtle each keep
512 strokes and report full storage. Rivergame keeps 128 crossings for undo;
Turtle keeps the last 32 changed commands. These bounds keep longer sessions
predictable.

## A first tour

1. **KEYBOARD:** choose lesson 1, then try the case-matching lesson.
2. **SKETCH:** draw a few lines in different inks. Press U, move with the pen
   lifted, then press Y to restore the stroke with its original ink.
3. **PIANO:** play `A S D`, insert a Space rest, then play `F G`. Press P to
   hear the phrase, adjust the tempo, and remove the last entry with Z.
4. **RIVERGAME:** aim for seven safe crossings. U lets you recover from a
   mistake; H reveals only the next move and leaves the puzzle unchanged.
5. **SOLVER:** choose layout 3, press N several times, then P to let the search
   continue. The dots are queued cells; filled squares have been explored.

In **TURTLE**, enter these commands one line at a time:

```text
INK 2
REPEAT 4 [F 140; L 90]
U; F 220; D
INK 3
STAR
UNDO
HOME
SPIRAL
```

UNDO removes the whole previous command, including an entire repeated shape.
HOME changes position without drawing a connecting line. A syntax error changes
nothing in the picture. Commands may contain up to 120 characters and sixteen
operations; repeat counts are 1–36, with one unnested repeat block. Long input
scrolls within the command row and overflow is reported before execution.

## Learn by editing

Change the `.bas` files in this directory, then run them directly or rebuild
with `npm run package:electron-starter`. The programs separate input/rendering
from named state procedures so their rules can be read and exercised on their
own. The [game](specs/games.md), [graphics/music](specs/graphics.md) and
[teaching](specs/teaching.md) specifications explain those interfaces and bounds.

Try a focused edit: change the turn in Turtle's spiral recipe, compare the
three Solver layouts, change Bugzap's streak-bonus cap, or adjust the keyboard
practice sentences. Change one thing, run it, and compare what you expected
with what you see. Keep a copy of the working source before experimenting.

The package keeps every canonical `.bas` byte-for-byte, with a matching `.bbc`
that decodes exactly to its prepared source. It also contains **17 generated
`menu/` source/token pairs**, whose small return adapter serves the launcher.
They are alternate entry points for the same activities, not extra activities.
Keeping that adapter separate preserves standalone compilation for the
Brickwright WASM application target. Generated source is visible beside its
binary, and the package manifest hashes every shipped file. Repeated builds
with the same inputs and tokenizer are reproducible.

## Verification and remaining gaps

```sh
npm run test:electron-starter
npm run test:electron-starter:sdl
npm run test:electron-starter:launcher
```

The Linux x64 checks execute the real BASIC rules and interactive SDL entry
points, inspect populated frames, record piano audio, round-trip both kinds of
packaged source and exercise real relocated launcher journeys. Tests also
check that all **17 standalone activities emit successfully for
`wasm32-brickwright`**. Emission does not by itself qualify compiled execution
or browser input/audio. Browser runtime work is tracked in
[PR #152](https://github.com/CrispStrobe/crispbasic/pull/152).

The [manifest](manifest.json) keeps **19 identified historical names** distinct
from **18 implemented activities**. **BYE is still unimplemented**: its name is
known, but its original closing sequence needs observation. Other outstanding
work includes cassette-specific DODGEMS topology, historical timing/physics,
remaining teaching/demo observations, consumer adoption and platform coverage.
The [visual status](VISUAL-REVIEW.md) and [active plan](https://github.com/CrispStrobe/crispbasic/blob/5d1a7848438ccc736d338f9b48a8e694724b0eaa/PLAN.md) name the gaps.

The collection has not been qualified for BBC BASIC II, a 32 KB Electron,
CrispBASIC Compact, or a new cassette image. No Acorn ROMs, extracted fonts,
historical screenshots, music or cassette binaries are included. Runtime fonts
and synthesis retain their own notices.
