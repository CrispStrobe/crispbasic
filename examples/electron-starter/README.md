# Electron-inspired starter programs

Eighteen independently written BBC BASIC activities: games, drawing and music
tools, animated demonstrations and keyboard lessons. The **10 December update**
substantially improves eleven activities and makes the collection usable as one
session: quit an activity to return to its menu, then choose another.

![Current SDL screens](../../validation/electron-starter-20261210/preview.png)

These are BSD-3-Clause implementations inspired by the Acorn Electron
Introductory Cassette. The code, instructions, geometry and sounds are newly
authored. They remain adaptations rather than verified reproductions of every
historical screen or rule. [Authorship](PROVENANCE.md) ·
[Observed differences and current status](VISUAL-REVIEW.md) ·
[Qualification](../../validation/electron-starter-20261210/README.md)

## Start here

Use Node.js 22 or later and the [host build tools](../../PORTABILITY.md).
From the repository root, build both runtimes once and generate the collection:

```sh
npm run build:native
npm run build:sdl:native
npm run package:electron-starter
node .build/electron-starter/run.mjs
```

The native console runtime supplies the tokenizer. Full BBCSDL supplies the
interactive window, graphics, keyboard and sound.

At the welcome screen, press a key. At the menu, enter a number and press
**Return**. **N/P** changes page, **D** repeats the welcome and **T** sets the
shared clock using `HH:MM:SS`. Commands also need Return. **Q in an activity
returns to the same menu page; Q at the menu exits the collection.**

Start a standalone activity directly:

```sh
node .build/electron-starter/run.mjs piano
node .build/electron-starter/run.mjs gomoku
node .build/electron-starter/run.mjs marslander
```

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
| **INTRO** | Two-page activity browser, return to the same page, welcome demonstration and shared clock. | Number/command + Return; N/P, D, T, Q. |
| **KEYBOARD** | Three lessons: find keys, match letter case, type a sentence. A drawn key guide highlights the next key; results show accuracy, mistakes and typing speed. | 1/2/3 select; Space starts/continues; R repeats; Tab returns to lessons. |
| **SKETCH** | Three ink colours, pen-up travel, adjustable step size and undo of up to 512 retained strokes. | WASD/arrows move; P pen; 1/2/3 ink; +/- step; U undo; C clear. |
| **PIANO** | Five selectable octaves, corrected pitch labels, the latest 24 notes with their octaves, and interruptible playback. | A W S E D F T G Y H U J K play; [ / ] or arrows change octave; N note printing; P playback; C clear. |
| **DODGEMS** | Collect every dot while avoiding a rival. Choose speed, pause, complete boards and keep a session best. Starts paused so you can read the controls. | WASD/arrows steer; 1–9 or +/- speed; P/Space pause; R restart. |
| **BIORHYTHMS** | Gregorian date validation and three illustrative sine curves. A mathematics exercise, with no health-prediction claim. | Enter dates; R repeat. |
| **CLOCK** | Analogue and digital views with elapsed-time and midnight handling. Reuses time set in INTRO while other activities run. | R sets a new time. |
| **GOMOKU** | A 19 × 19 cell board, red/white counters, choice of first player, tactical opponent and a flashing winning line. | Choose first player as labelled; WASD/arrows move; Space/Return place; R rematch; F choose starter again. |
| **MESSAGE** | An original explanation of cassette sides and the modern collection. | Key to continue. |
| **PATTERNS** | Bounded eightfold geometric designs. | N new pattern; R reseed. |
| **MARSLANDER** | Filled Martian terrain and a small craft. Land gently, earn speed-based points, refuel and take off for the next site. | Y/X or A/D tilt; Space/W thrust; N take off after landing; P pause; R restart. |
| **BUGZAP** | Small white sprites and a long collision-tested beam, with rounds, accuracy and a session best. | Z/X or A/D move; Space/W fire; P pause; R restart. |
| **ISLAND** | A compact palm island, cyan sky and dark-blue sea that changes with time. | P pause; T add wind; B show/hide the optional boat. |
| **PLANETS** | Rotating wire spheres plus an orbit view with correctly ordered overlap. Sizes and speeds are illustrative. | V view; P pause; +/- speed; R reset animation. |
| **GREETER** | A scripted conversation toy with a remembered name and greeting style. | Follow its numbered/letter choices. |
| **RIVERGAME** | Farmer, fox, chicken and grain crossing puzzle. | 0 empty boat; F/C/G cargo; R restart. |
| **TURTLE** | Retained drawing from movement and turn commands. | F/B distance; L/R angle; U/D pen; C clear; H help. |
| **SOLVER** | Editable maze and animated finite shortest-route search. | WASD move; Space wall; B/E endpoints; P search; C clear; R reset. |

**Q exits every activity.** For TURTLE and line-entry prompts, press Return too.
For games, high scores last for the current activity run, including its
restarts; they are not saved to disk. Piano playback uses a fixed tempo rather
than recording keystroke timing. When Sketch reaches 512 strokes it asks you to
undo, clear or lift the pen; it does not silently drop old drawing data.

## Learn by editing

Change the `.bas` files in this directory, then run them directly or rebuild
with `npm run package:electron-starter`. The programs separate input/rendering
from named state procedures so their rules can be read and exercised on their
own. The [game](specs/games.md), [graphics/music](specs/graphics.md) and
[teaching](specs/teaching.md) specifications explain those interfaces and bounds.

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
The [visual status](VISUAL-REVIEW.md) and [active plan](../../PLAN.md) name the gaps.

The collection has not been qualified for BBC BASIC II, a 32 KB Electron,
CrispBASIC Compact, or a new cassette image. No Acorn ROMs, extracted fonts,
historical screenshots, music or cassette binaries are included. Runtime fonts
and synthesis retain their own notices.
