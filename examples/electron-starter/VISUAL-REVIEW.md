# Original-screen comparison and implementation status

## Implementation update — 10 December 2026

The table below supersedes the **current prototype** descriptions in the
archived 9 December comparison. Changes use the recorded observations and
[User Guide chapter 4](https://www.acornelectron.co.uk/ugs/electron/acorn_computers/ug-english/chapter004_eng.html),
with newly written code, text and geometry. No historical image is shipped.
[Current SDL captures and qualification](https://github.com/CrispStrobe/crispbasic/blob/5d1a7848438ccc736d338f9b48a8e694724b0eaa/validation/electron-starter-polish-20261210/README.md)
show the actual new output, not historical reference screens. The later
usability pass adds independently designed teaching and composing controls;
it supplies no new historical observations.

| Activity | Implemented since the comparison | Still not established |
| --- | --- | --- |
| INTRO / CLOCK | Arrow browsing, launch by name, activity cards, return to the selected entry and elapsed shared time. Standalone clock entry remains available. | Exact historical welcome/time-entry sequence and clock presentation. |
| KEYBOARD | Drawn key guide and separate find-key, exact-case and timed sentence lessons. | Complete physical Electron keyboard diagram and original lesson content/order/timing. |
| SKETCH | Visible palette and pen controls, adjustable step size, retained colours and undo/redo. | Readable original controls, exact tool/palette behaviour. |
| PIANO | Octaves 3–7, 24 note/rest slots, octave digits, note-print toggle, 40–240 BPM replay and score editing; corrected C4 pitch. | Original key mapping, musical layout and note-print timing. Replay, rests and tempo controls are new features. |
| DODGEMS | Adjustable speed, pause, one point per dot plus one per cleared board; session best. | Cassette-specific track topology, original opponent behaviour and forced turns at excessive speed. The new street lattice is retained. |
| GOMOKU | 19-by-19 cells enclosed by twenty lines per axis, centred red/white counters, choice of starter, flashing winning line. | Original AI, exact layout/timing. Our explicitly labelled Y/N question is from the player's perspective. |
| MARSLANDER | Filled terrain, small craft, landing-speed rewards up to 5,000, +30 fuel, continued flights, cockpit instruments and a paused guide. | Original terrain, physics, collision thresholds and score interpolation. Our alternate-pad objective and limits are specified separately. |
| BUGZAP | Small sprites, long beam with swept collision checks, three speeds, hit streaks, effects and a paused guide. | Original movement, firing cadence and outcomes. Statistics, speed options, streaks, guide and best score are new. |
| ISLAND | Compact island with palm silhouettes, cyan sky and dark-blue animated sea with rough periods. | Exact historical composition/animation. The optional boat is a new addition. |
| PLANETS | Large rotating wire-grid spheres, with the original new orbit demonstration retained as a second view. | Firm program attribution and full original sequence. The new projection/geometry is independently authored. |
| BYE | No implementation added. | Its visible closing sequence and exit behaviour still need observation. |
| RIVERGAME | Independently drawn characters, recent crossings, bounded undo and optional shortest-route next-move hints. | Original teaching/display sequence; new art and assistance do not reconstruct it. |
| TURTLE | Aliases, sequences, bounded repeat blocks, coloured retained strokes, recipes, whole-command undo and visible long-input handling. | Original grammar, coordinate conventions and turtle-family screen identity. |
| SOLVER | Three editable mazes, run/pause/step controls and separate frontier/explored/path feedback. | Original screen identity and interaction; these teaching controls are new. |
| Other activities | Existing implementations retained. | Earlier gaps below still apply to BIORHYTHMS, MESSAGE and GREETER; PATTERNS attribution remains open. |

Source and SDL checks establish modern runtime behaviour. Successful
`wasm32-brickwright` C emission for the seventeen standalone activities is
recorded separately; it is not a browser-execution or historical-fidelity result.

## Archived observation record — 9 December 2026

### Finding before the implementation update

The eighteen implemented programs are independently authored **functional
prototypes**. Their first validation inspected only their own output. The
subsequent inspection of historical screenshots and public video stills found
substantial differences in screen layout, controls and, where visible, game
structure. Passing modern SDL tests does not establish historical fidelity.

The English INTRO index also identifies **BYE**, which is absent from the
implementation. Its fifteen main entries plus the four book activities account
for nineteen names. The manifest now distinguishes **19 identified** from
**18 implemented**. This does not verify a particular physical tape's directory
or resolve the catalogues' differing release dates.

## What was actually inspected

Researchers downloaded and viewed the image pixels, including full-size archive
captures. Search descriptions, placeholder galleries and video titles were not
treated as screenshots. The video evidence consists of public thumbnails and
storyboard stills; the video stream was not watched. The storyboard has one
120-by-90 tile per second, so it supports coarse composition comparisons only.
Its transitions and edited sequence do not establish program timing.

| Reference | Inspected material | Provenance and limits |
| --- | --- | --- |
| E1–E3 | English INTRO welcome, fifteen-name index, and KEYBOARD Part 1; three 640-by-512 images | [LaunchBox Electron gallery](https://gamesdb.launchbox-app.com/games/images/71381-introductory-cassette). Archive classification supplies the platform attribution; the captured machine/ROM and exact tape revision are not documented. |
| V1 | Three public storyboard sheets and larger GOMOKU/PIANO stills | [AEW video labelled Acorn Electron Introductory Cassette](https://www.youtube.com/watch?v=I_2sS-tlUm0). The larger images are [GOMOKU](https://i.ytimg.com/vi/I_2sS-tlUm0/hqdefault.jpg) and [PIANO](https://i.ytimg.com/vi/I_2sS-tlUm0/hq2.jpg). Untitled demo frames remain provisionally attributed. |
| B1–B2 | MARSLANDER and BUGZAP, 640-by-512 | [Mars Lander, archive 4240](https://www.bbcmicro.co.uk/game.php?id=4240) and [Bugzap, archive 4238](https://www.bbcmicro.co.uk/game.php?id=4238). Both entries explicitly associate the game with the Electron cassette, but these are BBC Micro archive captures. The Electron-labelled storyboard corroborates their broad appearance. |
| B3–B4 | Two DODGEMS screens, 640-by-512 | BBC Micro [Arcade Action, 331](https://www.bbcmicro.co.uk/game.php?id=331) and [Fun Games, 3311](https://www.bbcmicro.co.uk/game.php?id=3311). Related-looking versions from different compilations; neither proves the Electron cassette's layout. |
| G1–G3 | German welcome, fifteen-entry index and PIANO, 320-by-256 | [Einführungskassette gallery](https://acornelectron.co.uk/info/electron/acornsoft/Einfuhrungskassette.html), catalogued as German/Electron. A different language edition; the index ends with BISBALD. |
| T1–T2 | RIVERGAME and a turtle-family drawing screen, 320-by-256 | [Start Programming with the Electron review](https://acornelectron.co.uk/eug/revs/addison/Start_Programming_With_The_Electron_000.html). A later repackaging of the four book activities. Its new menu is not evidence of the original cassette launcher. T2 has no identifying program title, so TURTLE versus SOLVER is unresolved. |

The research also checked a Creative Graphics thumbnail gallery and a BBC
Games of Strategy GOMOKU image. These are different releases and are excluded
as proof of the cassette's output. A second video could not be inspected beyond
its public listing. No original program download, listing or disassembly was
opened for this visual comparison. See the [process record](PROVENANCE.md) for
the incidental implementation excerpts exposed by search results.

Reference filenames, URLs, image dimensions and SHA-256 values are recorded in
the repository's `validation/electron-starter-20261209/visual-reference-index.json`.
Historical images are reference material and are not included in the repository
or generated collection package.

## Inventory correction

E2 visibly lists, in order:

INTRO, KEYBOARD, SKETCH, PIANO, DODGEMS, BIORHYTHMS, CLOCK, GOMOKU, MESSAGE,
PATTERNS, MARSLANDER, BUGZAP, ISLAND, PLANETS, BYE.

E1 separately states that the main cassette sequence contains fifteen programs.
The [original User Guide, chapter 4](https://www.acornelectron.co.uk/ugs/electron/acorn_computers/ug-english/chapter004_eng.html)
describes four additional book activities; the book collection identifies them
as GREETER, RIVERGAME, TURTLE and SOLVER. This reconciles the advertised count.
Only BYE's name has been established here, not its complete closing sequence.

## Comparison against the 9 December implementations

The prototype column describes the 9 December source and generated SDL frames. An absent
HUD or control in one historical frame does not prove that the original never
shows it. A menu entry establishes a name, not a gameplay screenshot.

| Activity | Visible historical evidence | Current prototype and remaining work |
| --- | --- | --- |
| INTRO | E1–E2: green border, white panel, coloured welcome/index; fifteen names including BYE. | New geometric welcome and two-page eighteen-entry launcher. Record the original page/input sequence; keep the modern launcher distinct from the historical activity. |
| KEYBOARD | E3: full Electron keyboard drawing and a Part 1 Caps Lock lesson. V1 around 38–41 s shows a timed character-finding drill. | Short phrase-typing exercise. Missing the observed keyboard diagram, modifier lesson and staged drill. |
| SKETCH | V1 around 49–51 s: framed black canvas, lower control/palette strip and a blue horizontal stroke. | Basic pen/cursor and three-ink drawing tool. Obtain readable controls before specifying the original tool/palette behaviour. |
| PIANO | V1 larger still: white background, accumulated notes, octave arrows and note-print toggles. G3 corroborates the layout in German. | Already has a piano keyboard and stave, but only shows the last note, uses a fixed octave and different key mapping. Missing octave selection, note retention and the visible toggles. |
| DODGEMS | No confirmed Electron-cassette gameplay frame found. B3–B4 show nested green rectangular tracks with cross-shaped openings. | Four-by-four street lattice. The alternate screens expose a possible structural mismatch; obtain cassette-specific evidence before adopting their topology. |
| BIORHYTHMS | Name established; no suitable original activity screenshot found. | Dates and sine curves are implemented. Original graph layout, labels and input presentation remain visually unverified. |
| CLOCK | Name established; no suitable original activity screenshot found. | Standalone analogue/digital clock. Original modes and the clock's connection to INTRO need observation. |
| GOMOKU | V1 larger still: twenty green lines per axis enclose 19-by-19 cells; red/white counters sit inside cells; thinking status below. | Eleven-by-eleven intersections with cyan/pink counters. Board dimensions, placement convention and presentation differ. Original first-player choice is also missing. |
| MESSAGE | Name established; no confidently identified screen found. | New explanatory pages. Original side-change/continuation sequence needs observation. |
| PATTERNS | V1 includes colourful symmetric geometry, but individual demo frames are not reliably titled. | Eightfold radial designs. Specific frame attribution, regeneration controls and visual evolution remain to be verified. |
| MARSLANDER | V1 around 31–37 s and B1: red filled terrain, black sky and a tiny craft. B1 resolves the craft as yellow. | Outlined terrain, two cyan pads, stars and permanent fuel/speed/tilt readouts. Layout and rules need a historical brief; the screenshots do not establish physics. |
| BUGZAP | V1 around 29–30 s and B2: sparse black field and small white objects; B2 resolves a long vertical beam. | Framed playfield, pink bug, cyan launcher, short bolt and persistent score/round/controls. Original movement, firing cadence and outcomes need observation. |
| ISLAND | V1 around 11 s: small green island, palm trees, cyan sky and dark-blue textured sea. | Broad hilly coast, round-canopy trees and an added sailing boat. Scene content and sea presentation differ. |
| PLANETS | V1 around 13–14 s contains large blue wire-grid spheres and other 3D geometry; attribution is provisional. | Labelled flattened orbits around an invented star. The original program identity and depth/motion sequence need firmer evidence. |
| BYE | E2 lists the name after PLANETS; G2 ends with the translated closing entry. | No implementation. Observe its output and exit before writing it. |
| GREETER | Book activity identified in descriptive evidence; no reliable screenshot found. | Scripted greeting toy. Conversation screens and interaction sequence remain visually unverified. |
| RIVERGAME | T1: black field, blue angular river, small plotted figures, red loss text and visible procedure-name traces. | Larger labelled cargo boxes, two framed banks and wave lines. Different presentation; determine the teaching/display interaction without copying a listing. |
| TURTLE | T2, provisionally turtle-family: numbered rectangular boundary, marker near lower left, north/(1,1)/paint status. | Unnumbered canvas, centred east-facing cursor and different coordinate/command conventions. Exact program identity and input grammar remain open. |
| SOLVER | No separately identifiable original screen. T2 could be related because the book describes SOLVER as a turtle extension. | Separate maze editor and shortest-route animation. A maze-solving objective alone does not establish equivalent user interaction. |

## Behaviour described separately from screenshots

The User Guide supplies additional externally visible requirements that our
prototype specifications did not preserve. These are documentary observations,
not conclusions inferred from the image pixels:

- DODGEMS has a speed control and awards one point per dot plus one for clearing
  a board. Our prototype has no equivalent speed input and uses different scores.
- GOMOKU asks who starts and flashes a completed winning line. Our prototype
  always lets the player begin and has a different end-of-game presentation.
- MARSLANDER describes successive take-offs after landing, a required distance
  to the next landing site, touchdown-speed scoring and fuel rewards. Our
  separate-descent, fuel-based scoring rules are newly invented.
- CLOCK continues the time entered in INTRO. Our clock asks for its own time.

These differences need an observation-based behaviour brief and implementation
work alongside the visual corrections. Still images cannot qualify AI strength,
collision thresholds, frame timing, fuel consumption, sound or all game states.

## Next acceptance criteria

For each historical activity, identify its edition and readable references,
write a brief separating observed behaviour from assumptions, and compare the
new implementation's start, interaction and exit states with those observations.
Record successful and failed game outcomes where relevant. Use newly written
source, text and graphics; no historical image becomes a shipped asset.

Keep three statuses separate: implemented as a modern prototype, observed
behaviour/presentation covered, and executable on the original Electron.
The eighteen BASIC sources were not changed during this audit. Its inventory
and documentation corrections do not complete the outstanding fidelity work.
