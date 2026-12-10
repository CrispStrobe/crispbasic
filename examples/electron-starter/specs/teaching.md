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
and a keyboard guide; INTRO and CLOCK share an entered time. The exercises,
key geometry, interface text and implementation remain original. Modern menu
return, timed feedback and other usability choices are design decisions, not
claims about unobserved historical interaction or timing.

## INTRO

An original framed welcome offers a geometric drawing and a three-note sound
demonstration. Two pages list the eighteen activities with short descriptions.
Enter a number followed by Return; N/P switch pages, D repeats the welcome,
T sets the collection clock, and Q exits the collection. Entry 18 repeats the
welcome without chaining back into itself. Menu input accepts only whole
indices 1–18 or the documented commands.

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
| `Y%` | Menu page, restored modulo 2 after an activity. |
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

Public logic: `FNmenuNumber(text$)`, `FNmenuUpper$(text$)`, and
`FNmenuClockValid(text$)`; CLOCK's restoration and storage contract is exercised
through `PROCclockRestore(tick%)` and `PROCclockStore(tick%)`.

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
farmer ends the round. Transporting all four to the far bank wins. Original
simple bank/boat/item drawings show every state. Empty boat, fox, chicken and
grain have distinct keys; R restarts; Q exits. Invalid choices do not move the
boat. A move status distinguishes unavailable cargo, a safe move, a loss and a
win.

Public logic: `PROCriverReset`, `FNriverSafe`, `FNriverWon`, and
`PROCriverMove(cargo%)`; cargo 0 is an empty boat, 1 fox, 2 chicken and 3 grain.
Global `bank%(0..3)` stores farmer followed by the items, with 0 near/1 far;
`riverStatus%` is 0 for rejected, 1 for safe, 2 for loss and 3 for victory.

## TURTLE

The drawing toy accepts F distance, B distance, L degrees, R degrees, U (pen
up), D (pen down), C (clear and reset), H (help), and Q. Positive/negative
numeric arguments are parsed strictly and limited to a useful range. Forward
movement is clipped at the canvas edge, so neither the turtle nor its line
leaves the drawing area. A movement procedure updates state without drawing;
pen-down segments are retained in a bounded 2048-line array. Redrawing those
segments and one cursor keeps the cursor clean and preserves the picture after
help. Reaching the line limit asks the user to clear; pen-up travel still works.
Heading 0 faces right and 90 faces up. The original help includes a square and
a spiral idea.

Public logic: `PROCturtleReset`, `PROCturtleMove(distance)`, `PROCturtleTravel(distance)`,
`PROCturtleTurn(degrees)`, `FNnumber(text$)`, and `FNisNumber(text$)`.
State uses `turtleX`, `turtleY`, `turtleAngle`, `turtlePen%`, plus the previous
position. Bounds are x 32..1248 and y 224..928. Lines stop at the first boundary
hit; overshoot is discarded.

## SOLVER

An original 17 by 11 maze is editable with W/A/S/D movement, space toggling a
wall, B placing the beginning, and E placing the exit. P animates a breadth
first search and highlights the reconstructed shortest route. R restores the
original layout, C clears internal walls, and Q exits. Outer walls remain
fixed and endpoints stay open and distinct. Each cell is enqueued at most
once; unreachable searches finish after at most 187 queue removals, and path
reconstruction is also bounded by the cell count. Q cancels animation.

Public logic: `PROCmazeInit`, `PROCmazeClear`, `PROCmazeSearchStart`, and
`PROCmazeSearchStep`. `maze%(x%,y%)` is 0 for open or 1 for wall;
`mazeStartX%/mazeStartY%` and `mazeEndX%/mazeEndY%` identify the endpoints.
`mazeSearch%` is -1 while editing, 0 while running, 1 when a route is found, and 2 when no route
exists. `mazeVisited%` counts removed queue entries. State procedures have no
waits, key reads or drawing.

## Validation

Native BBC BASIC tests use the actual procedures from each program. They check
lesson progression, exact-case errors, empty/control input, rates and timer
rollover; strict menu/time entry and shared-clock state; century leap years,
month/day rejection and ordinal date differences; legal,
unavailable, losing and winning river moves; turtle turns and first-edge
clipping; and both reachable and unreachable maze searches with finite visit
counts. Additional source checks verify the entry structure and licensing.
SDL journeys must complete the three keyboard stages, accept cancellation and
show readable controls. Packaged-launch acceptance must distinguish standalone
exit from menu return, retain the menu page and clock, recover from missing
companions, and check exact tokenized/source round trips for generated files.
