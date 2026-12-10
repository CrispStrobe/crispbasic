# Teaching and demonstration programs

These are new BSD-3-Clause programs with independently authored text, drawings,
sounds, exercises and maze layouts. The initial teaching prototypes were
written from the functional brief. The subsequent
[original-screen comparison](../VISUAL-REVIEW.md) identifies historical
differences; the [process record](../PROVENANCE.md) distinguishes implementation
from later research. These specifications do not claim exact reproductions.

Each source has a short entry point (`PROCmain`, then `END`) and ordinary BBC
BASIC procedures/functions below it. Pure state operations can be exercised by
the native interpreter without entering an interactive loop. Full interactive
programs target BBC BASIC for SDL: MODE 1 uses the 1280 by 1024 logical graphics
space and 40-column text; MODE 6 provides 40-column text. Q exits an activity;
when launched through the packaged menu, it returns to that menu.

## Design update — 10 December 2026

The update uses the User Guide behaviour and the already-inspected visual
observations recorded in the comparison above. KEYBOARD gains staged practice
and a keyboard guide; INTRO and CLOCK share an entered time. Further original
usability work adds an activity browser and help cards, a small TURTLE drawing
language, optional river-puzzle hints and undo, and a controllable maze search.
The exercises, key geometry, interface text and implementation remain original.
These additions, menu return and timed feedback are design decisions, not
claims about unobserved historical interaction or timing.

## INTRO

An original framed welcome offers a geometric drawing and a three-note sound
demonstration. Two pages list the eighteen activities, nine per page, with a
visible selection and a short description for each. Up/Down moves the selection
by one, wrapping through the complete collection. Left/Right moves by nine to
the corresponding entry on the other page. Return with an empty input line
launches the selected activity.

Complete activity names are accepted case-insensitively, as are whole numeric
indices 1–18, from either page. Typed commands are followed by Return: N/P
changes page, H opens a short getting-started guide, T sets the collection
clock, D repeats the welcome, and Q exits. The welcome is also entry 18 or
`intro`; it is shown directly without chaining into itself. Input accepts up to
36 characters with Backspace, strips surrounding spaces, and rejects unknown
choices with a message. Arrows clear the partial input and move immediately.

Tab immediately opens the selected activity's card. `?`, `?3`, or `?piano`
followed by Return opens a card for the current selection, number or complete
name. Each card gives controls, an original suggestion to try, and the readable
`.bas` filename. Return or Space launches that activity; another key returns to
the list. The getting-started guide also returns with any key. Card text fits
the native 40-column screen. After an activity, both the page and the selected
entry are restored.

INTRO launches `menu/name.bbc` beneath its own directory. The packager produces
these menu companions with a guarded return to `@dir$+"intro.bbc"` after the
activity finishes. BBCSDL keeps `@dir$` at the initial INTRO directory across
CHAIN; the return must not climb to its parent. The package includes the
corresponding generated `.bas` source so
the return behaviour is inspectable. The canonical `.bas` and `.bbc` files at
the package root remain standalone: direct launch does not acquire a return
CHAIN. Paths follow the package directory, including after relocation into a
path containing spaces. A failed launch reports the problem and returns to the
menu; input never supplies an arbitrary path or BASIC command.

The collection reserves static integer variables across CHAIN:

| State | Contract |
| --- | --- |
| `Z%` | Launcher cookie `&454C53`; only this value enables a generated return. Clear it when leaving the collection. |
| `Y%` | Menu page, restored as `ABS(Y%) MOD 2` after an activity. |
| `U%` | Selected activity index, 0–17. Restore it only if it belongs to the saved page; otherwise select that page's first entry. |
| `V%` | Clock cookie `&434C4B`; identifies valid shared clock state. |
| `W%` | TIME tick corresponding to the stored whole second. |
| `X%` | Seconds since midnight, constrained to 0–86399. |

T accepts exactly `HH:MM:SS`, with hours 00–23 and minutes/seconds 00–59.
Invalid entries prompt again; Q leaves the previous time unchanged. CLOCK
restores valid shared state only for a menu-launched session, adds elapsed
TIME, and stores the result when leaving. The saved tick preserves fractional
seconds, so other activities do not stop the clock. Direct CLOCK launch retains
its own time-entry flow. Both the shared clock and the launcher cookies are
cleared when the collection exits.

Public logic: `PROCmenuInit`, `PROCmenuMove(delta%)`,
`FNmenuChoice(text$)`, `FNmenuNumber(text$)`, `FNmenuUpper$(text$)`, and
`FNmenuClockValid(text$)`. `FNmenuRead$` handles interactive navigation and
`FNmenuInfo$(index%)` displays a card. CLOCK's restoration and storage contract
is exercised through `PROCclockRestore(tick%)` and `PROCclockStore(tick%)`.

## KEYBOARD

The menu offers three lessons. Press 1/2/3 to select one or Space to begin the
sequence:

| Lesson | Exercise and feedback |
| --- | --- |
| FIND | Follow highlighted home-row keys, a semicolon and the digits. |
| CASE | Match an original mixed-case sequence using Shift or Caps Lock; the guide highlights Shift for an uppercase target. |
| TYPE | Copy one of four original sentences, with elapsed time, errors, accuracy and correct characters per minute. |

A four-row keyboard drawing highlights the next required key in teal. A wrong
key is marked in amber and counts as one error without advancing the target.
Case matching is exact. The diagram is an independently drawn teaching guide,
not an assertion that a particular Electron keyboard layout has been reproduced.
Case feedback follows the character received; it does not inspect the host's
physical modifier or Caps Lock state.

Q exits at the menu, during practice and after a result. Tab returns to the
lesson menu. After completion, R repeats the lesson and Space advances; after
TYPE it selects the next sentence. Empty, multi-character and control input
does not count as typing. Lessons reserve Q for exit and contain no Q target.
Timing uses elapsed centiseconds, handles the signed TIME boundary and uses a
safe denominator for a zero-duration result. Drawings and state updates remain
separate so native tests can exercise the actual lesson rules.

Public logic: `PROCkeyboardLesson(stage%,exercise%)`, `PROCtypeReset(target$)`,
`PROCtypeKey(key$)`, `FNtypingAccuracy`, `FNtypingRate(centiseconds%)`, and
`FNtypingElapsed(now%,then%)`. Rendering uses `PROCkeyboardMenu` and
`PROCkeyboardDraw(elapsed%,finished%)`.

## BIORHYTHMS

A date-arithmetic and sine-curve demonstration explicitly says that the
historical biorhythm idea does not predict health, ability or the future.
It accepts a birth date and a later reference date with Gregorian validation
for years 1 through 9999, including the 100-year and 400-year leap-year rules.
An ordinal-day function starts 1 January 1 at day zero. Three labelled curves
use periods of 23, 28 and 33 days and show 31 days centred on the reference
date. Invalid dates and a reference date before the birth date prompt again.
Q exits and R repeats with new dates.

Public logic: `FNleap(year%)`, `FNmonthDays(month%,year%)`,
`FNdateValid(day%,month%,year%)`, `FNdayNumber(day%,month%,year%)`, and
`FNcycle(elapsed%,period%)`.

## MESSAGE

An original explanation describes why cassette collections once asked users to
change sides and explains that these modern files are selected directly. A key
continues between two small pages; Q exits. No historical text is reproduced.

## GREETER

A small rule-based conversation toy remembers the entered name and one of
three greeting styles for the current run. It identifies itself as a scripted
toy, accepts bounded text, offers fresh greetings, permits changing the name or
style, and exits on Q. It does not claim understanding or artificial
intelligence.

## RIVERGAME

The farmer must take a fox, chicken and grain across a river. The boat carries
the farmer alone or the farmer with exactly one item already on the same bank.
Leaving the fox with the chicken, or the chicken with the grain, without the
farmer loses the round. Transporting all four to the far bank wins. Original
bank, boat and animal drawings show the arrangement, departure direction and
available passengers. The display also shows crossing count, undo depth and
the latest seven crossings with directional arrows.

| Key | Action |
| --- | --- |
| `0` | Cross alone. |
| `F`, `C`, `G` | Take the fox, chicken or grain. |
| `U` | Undo the latest accepted crossing, including a losing or winning move. |
| `H` | Reveal one next safe move on a shortest remaining route and its remaining crossing count. |
| `R` | Restart with everyone on the near bank; clear crossing count, history, hints and feedback. |
| `Q` | Exit. |

An unavailable passenger does not move the boat, increment the count or consume
undo history. After a loss or win, further crossings are frozen until undo or
restart. History retains the latest 128 accepted crossings, discarding the
oldest when full. Undo restores the previous arrangement and decrements the
crossing count; after a long experiment it can therefore stop at an earlier
position rather than at the initial bank. Reset reuses the allocated arrays.

Hints are optional and never move a piece. A breadth-first search considers the
sixteen possible arrangements, queuing each safe arrangement at most once. It
returns one first move of a shortest safe route to the far bank. A lost round
instead suggests undo; a won round identifies seven crossings as the shortest
complete solution. Feedback names the unattended pair responsible for a loss
and distinguishes a seven-crossing win from a longer solution.

Public logic: `PROCriverReset`, `FNriverSafe`, `FNriverWon`,
`PROCriverMove(cargo%)`, `PROCriverUndo`, and `PROCriverHint`. Cargo 0 is an empty
boat, 1 fox, 2 chicken and 3 grain. `FNriverState` and `PROCriverState(state%)`
encode/decode the four bank bits; `FNriverNext(state%,cargo%)` rejects unavailable
or unsafe transitions. Global `bank%(0..3)` stores farmer followed by the items,
with 0 near/1 far; `riverStatus%` is 0 for rejected, 1 for safe, 2 for loss and
3 for victory. `riverHintCargo%` is -1 without a suggested move, and
`riverHintSteps%` is the number of remaining crossings in the suggested route.

## TURTLE

An original small drawing language combines movement, retained coloured ink,
sequences, bounded repetition and undo. Commands are case-insensitive, permit
surrounding spaces, and execute on Return. The picture, position, heading, pen,
ink and last-command feedback remain visible while entering the next command.

| Command | Action |
| --- | --- |
| `F`, `FD`, `FORWARD` number | Move forward by the distance. |
| `B`, `BK`, `BACK` number | Move backward by the distance. |
| `L`, `LT`, `LEFT` number | Turn left by the angle in degrees. |
| `R`, `RT`, `RIGHT` number | Turn right by the angle in degrees. |
| `U`, `PU`, `PENUP` / `D`, `PD`, `PENDOWN` | Lift or lower the pen. |
| `I`, `INK` number | Select ink 1 white, 2 teal or 3 amber; earlier strokes retain their colours. |
| `HOME` | Centre at (640,576), facing right, without drawing a connecting line; preserve pen and ink. |
| `Z`, `UNDO` | Restore the previous changed command's picture, position, heading, pen and ink. |
| `C`, `CLEAR` | Start a new page at the centre, facing right, with pen down and teal ink; clear undo history. |
| `H`, `HELP` | Show controls and recipes without losing the drawing. Any non-Q key returns. |
| `Q`, `QUIT` | Exit; Q also exits immediately from the help screen. |

A sequence separates drawing operations with semicolons:

```text
F 100; L 90; F 100
INK 3; PENUP; HOME; PENDOWN
```

A repeat applies to the complete bracketed sequence:

```text
REPEAT 4 [F 140; L 90]
REPEAT 5 [F 220; R 144]
```

`SQUARE` and `STAR` are standalone conveniences for those two recipes. `SPIRAL`
draws up to 32 segments, starting at distance 8, increasing by 5 each segment,
and turning left 89 degrees after each completed segment. Recipes start at the
current position and preserve earlier drawing. A spiral can also appear as a
drawing operation in a sequence. Clear, undo, help and quit are standalone
commands; they cannot be embedded in a sequence or repeat block.

The entire input is validated before any drawing changes. Unknown commands,
missing or extra arguments, invalid ink, trailing/empty semicolon operations,
malformed brackets and nested repeats refuse the line as a whole. Numeric
arguments are strictly parsed signed decimals of at most twelve characters;
movement and turns are limited to -10000 through 10000. A line holds at most
sixteen drawing operations. Repetition must have a whole-valued count from
1 through 36, and repeat blocks cannot be nested.

Interactive input accepts up to 120 characters. A horizontally scrolling
37-character tail stays within the 40-column screen; `<` indicates hidden
leading text. Backspace deletes from the complete input. Excess input displays
`!` and a limit message and is refused on Return, including excess whitespace.
The input buffer retains an excess-character marker and counts further typed
characters, so Backspace must remove the actual excess before a command becomes
valid. A long valid prefix is never silently executed after truncation.

Retained storage holds 512 pen-down strokes, each with its own colour, and the
latest 32 commands that changed drawing state. An entire sequence or repeat is
one undo entry. Invalid commands and commands that change nothing do not
consume history; a failed move at full capacity therefore does not hide the
last useful undo. Clear deliberately discards history. Arrays are allocated
once and reused on reset. Redrawing retained segments plus one cursor preserves
the picture through help, undo and redraw, without leaving old cursor marks or
a stale first stroke on an empty page.

Bounds are x 32..1248 and y 224..928. Heading 0 faces right and 90 faces up.
Movement that would leave the canvas is clipped to the first boundary,
discards overshoot and stops the remaining sequence or repeat. Attempting
another pen-down move at full stroke storage also stops execution and reports
undo/clear options; pen-up travel remains possible. Partial execution caused
by an edge or capacity limit can be undone as one command.

Public logic: `PROCturtleReset`, `PROCturtleCommand(command$)`,
`PROCturtleParse(text$)`, `PROCturtleUndo`, `PROCturtleMove(distance)`,
`PROCturtleTravel(distance)`, `PROCturtleTurn(degrees)`, `FNnumber(text$)`, and
`FNisNumber(text$)`. State uses `turtleX`, `turtleY`, `turtleAngle`, `turtlePen%`,
`turtleColour%`, `turtleLines%` and `turtleHistoryCount%`. `turtleValid%` reports
input acceptance; `turtleClipped%` and `turtleFull%` report execution limits.
`FNcommand$` and `PROCcommandDraw` implement the interactive input line.

## SOLVER

An original 17 by 11 maze lets the user edit walls and endpoints and inspect a
breadth-first search. The 15 by 9 interior is editable; the outer walls remain
fixed. Start and exit remain open and distinct. Three layouts offer contrasting
searches: a long alternating corridor, an open field and three dividing walls
with two gates each. Layout selection resets the cursor and start to (1,1),
the exit to (15,9), and clears all search state.

| Key | Action |
| --- | --- |
| Arrows or `W/A/S/D` | Move the editor cursor inside x 1..15, y 1..9. |
| Space | Toggle an interior wall unless the cursor is on an endpoint. |
| `B`, `E` | Set the beginning or exit at the cursor, opening that cell; refuse to overlap the other endpoint. The display labels these cells S and E. |
| `P` | Start a fresh search when no search is running; otherwise pause/resume the current search. |
| `N` | Expand exactly one queued cell and leave the search paused; start a fresh search first if necessary. |
| `X` | Stop and clear the search, retaining the maze, endpoints and cursor. |
| `1` or `R` | Restore the original long-corridor layout. |
| `2` or `C` | Clear interior walls and restore the default endpoints/cursor. |
| `3` | Load the gates layout. |
| `Q` | Exit, including during search. |

A running, unpaused search expands one queued cell per main-loop tick. Pause
and single stepping preserve its queue and progress. Moving the editor cursor
does not cancel it; an accepted wall or endpoint edit clears the obsolete
search before further editing. Attempts to wall off an endpoint or place one
endpoint on the other leave it protected.

The display distinguishes queued frontier cells, expanded cells, the currently
expanded cell, the shortest reconstructed route and the editor cursor. It
reports explored count, remaining frontier count, paused/running state, and the
shortest route length in steps. Each cell is enqueued at most once. Searches and
route reconstruction are bounded by the 187 cells; a blocked route reports
failure instead of looping. The queue/board arrays are allocated once and
reused by clear, reset and layout changes.

Public logic: `PROCmazeInit`, `PROCmazeClear`, `PROCmazeGates`,
`PROCmazeKey(key$)`, `PROCmazeTick`, `PROCmazeForget`, `PROCmazeSearchStart`, and
`PROCmazeSearchStep`. `maze%(x%,y%)` is 0 for open or 1 for wall;
`mazeStartX%/mazeStartY%` and `mazeEndX%/mazeEndY%` identify the endpoints.
`mazeSearch%` is -1 while editing, 0 during a search, 1 when a route is found,
and 2 when no route exists. `mazePaused%` controls automatic expansion.
`mazeSeen%` distinguishes unseen (0), frontier (1) and expanded (2) cells;
`mazeVisited%` counts removed queue entries, and `mazeTail%-mazeHead%` is the
remaining frontier. `mazeLength%` counts route cells, so the displayed step
count is one less. State procedures have no waits, key reads or drawing.

## Validation

The tests exercise the shipped BASIC procedures, rather than a second
implementation of their rules:

| Test file | Covered behavior |
| --- | --- |
| [`electron-starter-teaching.test.mjs`](https://github.com/CrispStrobe/crispbasic/blob/5d1a7848438ccc736d338f9b48a8e694724b0eaa/tests/electron-starter-teaching.test.mjs) | Strict menu/time input, case-insensitive activity lookup, selection wrapping and card widths; keyboard lesson/error/rate/timer logic; Gregorian boundaries; basic river legality, turtle movement and maze reachability. |
| [`electron-starter-turtle.test.mjs`](https://github.com/CrispStrobe/crispbasic/blob/5d1a7848438ccc736d338f9b48a8e694724b0eaa/tests/electron-starter-turtle.test.mjs) | Complete sequence validation, aliases, repeat closure, retained ink, HOME, recipes, grouped undo, history rollover, clipping, 512-stroke capacity, useful undo after a refused full move, and absence of stale ink after clearing or undoing the last stroke. |
| [`electron-starter-turtle-sdl.test.mjs`](https://github.com/CrispStrobe/crispbasic/blob/5d1a7848438ccc736d338f9b48a8e694724b0eaa/tests/electron-starter-turtle-sdl.test.mjs) | Real `PROCmain` keyboard input beyond 37 columns, Backspace editing, a malformed later token leaving the picture unchanged, overflow refusing a valid prefix, and recovery after deleting excess input. |
| [`electron-starter-puzzles.test.mjs`](https://github.com/CrispStrobe/crispbasic/blob/5d1a7848438ccc736d338f9b48a8e694724b0eaa/tests/electron-starter-puzzles.test.mjs) | River undo after loss/win, bounded history, shortest hints from every safe arrangement without moving pieces, a complete hint-guided solution, maze pause/step/edit transitions, all three layouts, exact frontier/expanded accounting, and repeated reset without growing array storage. |
| [`electron-starter-sdl.test.mjs`](https://github.com/CrispStrobe/crispbasic/blob/5d1a7848438ccc736d338f9b48a8e694724b0eaa/tests/electron-starter-sdl.test.mjs) | Actual interactive entry points, input/exit journeys and populated graphics frames. |
| [`electron-starter-launch.test.mjs`](https://github.com/CrispStrobe/crispbasic/blob/5d1a7848438ccc736d338f9b48a8e694724b0eaa/tests/electron-starter-launch.test.mjs) | Relocated generated launchers, standalone exit versus menu return, name/arrow/card navigation, restored selection/page and clock, and missing-companion recovery. |

The source checks verify entry structure, licensing and standalone WASM
application C emission. Packaging checks verify exact source/tokenized round
trips, including generated menu companions. Emission checks do not qualify
compiled execution or browser interaction; the runtime scope and reproducible
qualification records are described in the collection README.
