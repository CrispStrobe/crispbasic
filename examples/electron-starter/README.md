# Electron-inspired starter programs

Press **L** for German or English, **G** for a guided tour from INTRO through BYE, or **Space** to browse
all 19 programs. Each activity card shows the controls, a small challenge and
the source file to edit.

![Eight current SDL screens](https://raw.githubusercontent.com/CrispStrobe/crispbasic/111dc46599ecbe8a0a2b9d997c4c07ca0ca8ac1f/validation/electron-starter-workflows-20261210/preview.png)

These independently written BSD-3-Clause activities draw on the Acorn Electron
Introductory Cassette. We ran the archived English programs in emulation to
check their workflows. Our version adds keyboard shortcuts, undo, optional
hints and room to experiment. See [what we observed](WORKFLOWS.md),
[authorship](PROVENANCE.md) and [31 screenshots and test results](https://github.com/CrispStrobe/crispbasic/blob/111dc46599ecbe8a0a2b9d997c4c07ca0ca8ac1f/validation/electron-starter-workflows-20261210/README.md).

## Start here

Use Node.js 22 or later and the [host build tools](https://github.com/CrispStrobe/crispbasic/blob/111dc46599ecbe8a0a2b9d997c4c07ca0ca8ac1f/PORTABILITY.md).
From the repository root, build both runtimes once and generate the collection:

```sh
npm run build:native
npm run build:sdl:native
npm run package:electron-starter
node .build/electron-starter/run.mjs
```

The native console runtime supplies the tokenizer. Full BBCSDL supplies the
interactive window, graphics, keyboard and sound.

### Switch languages

The package starts in English. Tap **L** at the welcome, a tour index or
any tour card to switch immediately. In the browser type **L**, **EN** or
**DE** and press Return. The clock, selected entry, visited programs and
tour position survive the switch. While playing, **Q** returns to the
launcher where you can change language before starting another activity.
At a text prompt, follow Q with Return. Direct launches end at the host.

**Deutsch** — Mit **L** wechselst du auf der Startseite und in der Tour
zwischen Deutsch und Englisch. Im Menü gib **DE**, **EN** oder **L** ein
und drücke die Eingabetaste. Mit **G** startest du die Kassetten-Tour,
mit der **Leertaste** kommst du zur Auswahl. Im Menü führt **B** mit
Eingabetaste zu den vier Buchprogrammen. **Tab** zeigt Tipps zur Auswahl.
Bei Texteingaben braucht auch **Q** eine Eingabetaste. Die Tastenbelegung
in KEYBOARD wählst du unabhängig von der Sprache.

```sh
node .build/electron-starter/run.mjs --lang de
node .build/electron-starter/run.mjs --lang de --list
node .build/electron-starter/run.mjs --lang de --info solver
node .build/electron-starter/run.mjs --lang de turtle
```

Game keys, program names and commands like `GRID` and `FREE` stay the same.
BASIC screen text spells umlauts as ae, oe and ue, and sharp s as ss.
Choose `--lang de` on each German launch. The launcher writes no preferences.

### Take a tour

1. Press **G** at the welcome screen. **T** lets you set a time now and
   see it running when you reach CLOCK. Enter `12:34:56` or type `12`, `34`,
   `56` with Return after each number. **2** jumps to side B.
2. Press **Space** for the first activity card. Left/right browses the
   cards. **Return** or **Space** launches one.
3. Press **Q** in the activity to finish that stop. At a typing prompt
   follow Q with Return. The next card offers **R** to replay the previous
   program. **Q** on a card returns to the browser.
4. In MESSAGE press **Space** to turn the cassette and again to continue.
   BYE counts how many different activities you tried. Press **N** to see
   another idea for a code change, then **Space** for the farewell.

### Choose freely

**Space** at the welcome screen opens the browser. Use up/down to select,
left/right to change page, **Tab** to see the card and **Return** to launch.
**Q** in a program brings you back to the same entry. The browser marks the
programs you have visited.

You can also type a name, number or command followed by **Return** from
either page. Try `piano`, `3`, `?piano` or `?3`. Use **G** for the cassette
tour, **B** for the four book exercises, **H** for help, **N/P** for pages,
**D** for the welcome, **T** for the clock and **Q** to exit.

### Launch one program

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
| **INTRO** | Guided cassette and book tours, challenges, remembered visits and a running clock. | G starts the main tour. Space opens the browser. |
| **KEYBOARD** | Six lessons including symbols, Caps Lock and a timed hunt with per-key and average times. | L cycles UK, US and German guides. Choose 1–6. Space continues, Tab returns to lessons. |
| **SKETCH** | Seven inks, eraser, free movement, row fill and shape previews. | Arrows move. 1–7 ink, 0 erase, 8 travel. L/B/O preview a line, box or oval. Space fills shapes. Return draws, X cancels. U/Y undo/redo. H helps. |
| **PIANO** | Switch keyboards without losing a tune. The last 24 notes and rests keep their lengths and octaves. | Tab switches. Arrows change octave, 2/4/8 set length, Space rests, +/- changes tempo. Return plays/stops, Backspace undoes, 0 clears, ? helps. |
| **DODGEMS** | Choose streets or three linked rings. A circle previews your destination. | T while paused changes course. P starts. Arrows steer on streets. I/O queues an inward/outward crossing, K cancels. 1–9 adjusts speed. |
| **BIORHYTHMS** | Date arithmetic and three sine waves. A maths exercise with no health prediction. | Return for a sample or enter two dates. Arrows browse, 1–3 isolate, 0 restores all. Z zooms, J jumps, H explains, R edits. |
| **CLOCK** | A numbered dial, large digital display or both. | Return at hours for noon. 1/2/3 selects a view. Space cycles and 4 resets. |
| **GOMOKU** | Choose the first player and board colours. Try to make five on a 19 × 19 board. | C changes colours. Arrows or Z/X and colon/slash move. Space places, H explains a move, U takes back, R restarts. Wins and draws persist across rematches. |
| **MESSAGE** | Turn over the cassette and see what comes next. | Space flips and continues. B turns back. |
| **PATTERNS** | Generate crossed fans or radial designs and change them as they draw. | Type two digits. Arrows tune, M mirrors, C recolours, P pauses, Space steps, Return replays, V hides controls, N changes family. |
| **MARSLANDER** | Fly successive deliveries. Watch the fuel warning, drift and approach speed. | Z or Y tilts left, X right. Space gives a short burn. B toggles sustained thrust, 0 levels, N takes off, H explains. |
| **BUGZAP** | Choose endless play or a ten-try challenge with a record for each speed. | C switches modes. Z/X moves, Space fires. Speed 1 adds a lead marker. 1–3 restarts at the chosen speed. P pauses, H helps. |
| **ISLAND** | Watch the changing sky and reflections, palm movement, waves and a sailboat. | 1/2/3 holds day, dusk or night. A resumes cycling. T adds wind, B toggles the boat, P pauses. |
| **PLANETS** | Follow a moon in front of and behind a rotating globe or explore a system of orbits. | 1/2 freezes a near/far pass. Up/down tilts, left/right steps, G toggles the path, P runs, V switches view. |
| **BYE** | Review the session and pick a coding experiment. | N changes idea, Space shows the closing screen. Any key returns. |
| **GREETER** | Teach up to eight visitors individual greetings, then visit again. | Blank name enters guided chat. N changes visitor, T teaches, S changes voice, M asks about mood, F forgets with confirmation. |
| **RIVERGAME** | Try seven safe crossings. Check who would be left behind before committing. | B switches guided and quick play. 0 travels alone, F/C/G chooses cargo. Space confirms each stage. X cancels, T traces, H hints, U undoes. |
| **TURTLE** | Two independent sketchbooks with their own pen, colour and undo history. | GRID opens the numbered field, FREE the drawing canvas. ? suggests a route in GRID. NEXT changes goal. PAINT X stamps each step. H lists commands. |
| **SOLVER** | Walk an editable maze, compare your step count with a shortest path and watch the search. | 1–7 selects a maze. T walks. G toggles free walking there. Return opens commands. Blank Return goes back. In the editor Space toggles a wall, P runs and N steps. |

**Q** exits an activity. At a text prompt press Return as well. Session data
stays in memory. Names in GREETER, game records, drawings and tunes last only
for that run of the activity.

## Try a few experiments

- **DODGEMS** starts paused. Press `T`, `4`, `I` and look for the destination
  circle. Try `5` before pressing Space. At speeds 1–4 the car can cross
  two lanes, at speeds 5–9 one. The car corners automatically on the rings.
- **GOMOKU** offers a second opinion. Press H to move the cursor to the
  suggested cell. Read the reason and decide whether to accept with Space.
  Try U after the reply and look for an alternative.
- **MARSLANDER** starts above a delivery pad. Let it descend without tilting.
  Try B at an altitude near 214. Tap B again when the downward speed
  approaches 5. Compare the landing report with an unpowered attempt.
- **BUGZAP** on speed 1 predicts a target position, including a bounce.
  Look for the V, then a circle when lined up. Waiting through another
  drop earns five more points but gives you less time.
- **PIANO** opens the Electron layout on the tour. Try `C V B N M` and
  Return. **O** switches recording off and **P** on. Press Tab for the
  Studio layout, also the default outside the tour. There, play `A S D F G`,
  press N to toggle recording and P to replay. Use Return in either layout.
- **SKETCH** starts with arrows or WASD. Space outside a preview switches
  to arrow movement with D for drawing and F for row fill. Try a filled
  oval, then clear with C and immediately press U to restore it.
- **TURTLE** opens in GRID during the book tour. Type `F 3; R 90; F 5` to
  reach (6,4). Try the [long spellings](WORKFLOWS.md#replay-a-short-example)
  used in the book exercises. Type `FREE` before the examples below.
- **SOLVER** starts in the maze editor. Press 3 and T to walk through the
  gates. Can you finish in 22 steps? Try H, then N to see a search step.
  T returns to your trail. Press Return and type `MAZE 4`, `FREE`, then
  `PAINT X:R 45:F 3` on separate lines to mark a wall. `SAFE` restarts
  with walls and scoring. See the [input comparison](BOOK-REPLAY.md).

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
seven Solver layouts, change Bugzap's streak-bonus cap, or adjust the keyboard
practice sentences. Change one thing, run it, and compare what you expected
with what you see. Keep a copy of the working source before experimenting.

The package keeps every canonical `.bas` byte-for-byte, with a matching `.bbc`
that decodes exactly to its prepared source. Each language has 19 main files
and 18 generated `menu/` companions with a guarded return to its own INTRO.
The 74 source/token pairs cover 19 activities. The `de-` prefix selects
German. Edit the canonical English source and the corresponding dictionary
in [de](de/activities.json) before rebuilding. German activity summaries,
controls and challenges live in `de/activities.json`. Each other dictionary
matches complete quoted strings in one BASIC file, including padding.
The build rejects stale keys and unrepresentable replacement strings.
Do not translate key codes, program names, procedure names or file paths.
The generated `de-*.bas` files are useful for experiments but the next build
replaces them.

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
check that all **18 standalone activities in both languages emit for
`wasm32-brickwright`**. Emission does not by itself qualify compiled execution
or browser input/audio. Browser runtime work is tracked in
[PR #152](https://github.com/CrispStrobe/crispbasic/pull/152).

The [manifest](manifest.json) includes all 15 main names and the four book
activities. Differences in timing, rules and presentation remain. See
the [observed workflows](WORKFLOWS.md) and [visual review](VISUAL-REVIEW.md).

The collection has not been qualified for BBC BASIC II, a 32 KB Electron,
CrispBASIC Compact, or a new cassette image. No Acorn ROMs, extracted fonts,
historical screenshots, music or cassette binaries are included. Runtime fonts
and synthesis retain their own notices.
