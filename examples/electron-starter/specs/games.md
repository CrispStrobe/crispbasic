# Game behaviour specifications

SPDX-License-Identifier: BSD-3-Clause

This describes the independently authored games after the 10 December 2026
improvements. The initial prototype specifications preceded implementation;
this revision incorporates the documented controls and visible motifs recorded
in the [original-screen comparison](../VISUAL-REVIEW.md). See the
[provenance record](../PROVENANCE.md) for the development process and references.
No historical image, program binary or extracted graphic is a shipped asset.

The [Electron User Guide, chapter 4](https://www.acornelectron.co.uk/ugs/electron/acorn_computers/ug-english/chapter004_eng.html)
provides these behavioural observations:

| Game | Documented behaviour used in the revision |
| --- | --- |
| DODGEMS | Adjustable speed, one point per dot, one additional point for clearing the roads, and a faster opponent on subsequent boards. |
| GOMOKU | A choice of first player, five counters in a straight line, flashing winning counters and Space to play again. |
| MARSLANDER | X/Y rotation, Space thrust, gentle upright landings on flat ground, speed-based scoring up to 5,000, another landing site beyond a required distance, and 30 fuel units per successful landing. |
| BUGZAP | Z/X launcher movement and Space to fire. |

The rules below state exactly what these modern implementations do. Newly
chosen geometry, AI, timing and physics remain distinct from historical
behaviour; neither this specification nor passing SDL tests establishes an
exact cassette reproduction or original-Electron compatibility.

All four use full BBCSDL, MODE 1, 1280 by 1024 logical graphics coordinates and
40 by 32 text cells. Q finishes an activity; R restarts it. Empty input is
checked before character conversion. Native rule tests call the same BASIC
procedures used by the interactive games.

## DODGEMS — Circuit Courier

A white player car and red rival drive on green roads. The independently drawn
street lattice has 19 by 13 positions, with four vertical roads and four horizontal
roads. The first board uses a spacing of six by four. Shifting the two inner
streets on each axis gives three repeating layouts, all with 112 road cells
and 111 dots. The player begins at the lower-left and the
rival at the upper-right. Each unvisited road dot scores **one point**; clearing
all dots adds **one point** and resets the roads for the next board. The starting
cell has no dot. Best score survives R within the current activity session.

The game opens paused. **P or Space** starts or pauses driving; **1–9** selects
speed and **+ / −** adjusts it, including while paused. The default is 5. R keeps
the selected speed and best score. Higher numbers mean shorter step intervals;
the interval is bounded below at seven centiseconds. Pausing freezes positions,
collision checks and scoring, and resuming discards elapsed paused time.

**WASD, arrows or Z/X and colon/slash** queue a turn, which happens at the first road position where
it is legal. Cars remain within the roads and grid. A shared cell or exchanged
edge is a collision. The rival chooses a non-reversing valid direction that
reduces its Manhattan distance to the player, with deterministic tie-breaking.
It moves every second player step initially, on two of three steps from board
4, and every step from board 8. At speeds 7–9, an approach to an intersection after the starting
step forces a perpendicular turn. A legal queued turn takes priority, then
left, then right. B brakes to speed 5. The independently designed street
grid is the default course.

**T** while paused or after a collision starts the other course and pauses
it. Each course has its own best. On the ring course 139 dots occupy three
rectangular circuits and four connecting bridges. The car turns corners by
itself. **I** (also X or right) queues an inward move, **O** (Z or left)
queues an outward move and **K** (down) cancels. Look for a white circle at
the next bridge and the destination ring in the header. Speeds 5–9 cross
one lane. At 1–4 you can cross two in the same direction. The innermost
and outermost rings limit the shift.

Try **T I 4** before starting. Watch the destination change from ring 2 to
ring 3. Start with Space. The crossing length locks on entry, so changing
speed halfway through cannot strand the car. A new request during a
crossing applies at the next bridge. Each intervening cell can score a dot
or cause a collision. The speed thresholds, steering, geometry and cue are
choices for this game.

The screen shows score, best, board, remaining dots, selected speed and a speed
gauge. Collision leaves a restart prompt over the board. Tests cover bounds,
queued turns, single dot consumption, both collision forms, progression, speed
limits, pause, and restart persistence.

## MARSLANDER — Mars Courier

**T** starts a three-stop practice route through the normal physics loop.
Press T again to fly from the current state. Practice never updates the
record. **R** starts the scored two-pad run. **S** cycles three four-site
surveys with horizontal wrap and minimum distances of 230, 350 and 500.
Yellow sites qualify. White sites permit a landing and launch without
credit. A credited survey stop adds 30 fuel up to 100, with another 10
for the softest grade. Each newly visited site in a set adds 500 points.
**V** brakes lateral drift with a 63-degree counter-burn. The arrow estimates
the stopping position. Vertical control remains with the pilot.

### Standard delivery

A small yellow craft flies over filled red terrain under a black sky. These
colours follow the observed motif; terrain vertices, craft geometry and screen
text are newly authored. Two pads occupy x=220..410 at height 170 and
x=805..1020 at height 225. The yellow pad marks the next scoring destination.

**Z** or **Y** turns left and **X** turns right. The cassette and guide
disagree about the left key. Both work, along with **A/D** and the arrows.
Dropping through 20 units of fuel gives an audible warning. **Space**, **W** or up requests
a 0.20-second pulse. **B** engages sustained thrust and a second **B**
cuts it. A pulse key switches from sustained thrust to one final pulse.
**0** levels the hull. Tilt is limited to 65 degrees in either direction.
**P** pauses physics and flight controls. **H** opens a flight guide, freezing
the simulation; closing it restores the prior pause state. P is ignored while
the guide is open. The main loop uses fixed 0.02-second physics steps and
bounded catch-up work. Gravity, thrust, fuel use, command lifetime and movement
units are implementation choices, not a reconstruction of historical physics.
Both rotating landing feet are checked along their swept paths, including
terrain crossed between frame endpoints. Out-of-bounds flight crashes.

A safe touchdown needs both feet on the same flat pad, tilt at most 10 degrees,
horizontal speed at most 22 units/second, and downward speed **strictly below
50 units/second**. The first scoring landing is on pad 1; later scoring landings
must reach the alternate pad at least 300 logical units from the previous
scoring landing. A safe return to the wrong or too-near pad earns neither points
nor fuel. These extra lateral, tilt, distance and destination rules are explicit
choices in this game.

A qualifying touchdown adds 30 fuel, capped at 100, and points based on the
magnitude of touchdown velocity. The implemented score is the nearest integer
to `5000 - 100 * speed`, with a lower bound of zero. The guide establishes the
zero-speed maximum and fuel award; this interpolation, the fuel cap and the
numerical distance are new choices. Awards accumulate only once per landing.

**N** takes off from the actual landed position, retaining the score and fuel;
it does not teleport the craft into a fresh descent. A safe non-scoring return
can also take off again. R starts a new flight with full fuel and zero score.
The session best survives restart. The screen retains terrain after a crash
and reports the relevant landing-speed, tilt, pad or flight-boundary problem.
The instruments show a fuel gauge, altitude above the ground under the hull,
signed lateral drift, descent speed, tilt and the next pad's direction. A
READY indicator means the speed and tilt thresholds are satisfied. Both feet
still need to reach a pad. On a fast descent, the brake cue estimates the
distance required to reach 40 down at the current tilt and full thrust,
plus 0.6 seconds of travel at the current vertical speed. This assumes
level ground and enough fuel. It operates as advice only. The landing or
crash report retains speed, drift, descent, tilt and the point award from
the instant of contact, even after the hull comes to rest.

Try **B** as the first descent passes 210 units of altitude. Press **B**
again as the descent speed falls to 5. In the 50 Hz regression replay,
starting the burn on step 280 and cutting it at that speed lands with a
speed of 18.08 and earns 3,192 points. Coasting from the same initial state
gives a crash at 174.6 to one decimal place in this game's units.
Pad numbers and a deterministic starfield are new
presentation choices. Tests cover these instruments, help/pause restoration,
continuous takeoff, scoring and refuelling,
non-scoring returns, alternate-pad progression, pause, boundary speeds, finite
fuel, and swept terrain contacts.

## BUGZAP — Bugzap

**B** starts Storm. A miss costs a drop and each drop adds five to the
next award. A spark targets the marked location. Evading it adds ten to the
next hit, capped at thirty. A hit clears any incoming spark. D, R and E show
the drop, streak and evasion components. Each speed has a separate Storm
record. **B** returns to the standard game.

**C** starts a ten-try challenge or returns to endless mode. A row of
markers tracks completed attempts. A plus marks a hit and a minus a miss.
The tenth attempt must finish before the result is graded. The report shows
hits, longest streak and score. Each speed remembers its best completed score
and corresponding hit count until exit, separately from the endless best.
A breach before completion ends the round without a challenge record.
R repeats the chosen mode and 1–3 starts it at a different speed.

A small white launcher, outlined bug and long white beam appear on a sparse
black field. **Z/X**, **A/D** or left/right move the launcher; **Space**, **W** or
up fires. One beam may be active at a time. **P** freezes movement, firing and
physics. R clears the current score, shot count and hit count while retaining
this activity session's best score. **1/2/3** starts a fresh attempt at trainer,
normal or quick speed, preserving the best. These multiply bug speed by 0.65,
1 or 1.25; the default is normal. **H** opens a range guide and restores the
previous pause state when closed. P is ignored while the guide is open.

Trainer speed predicts where the beam tip would meet the bug if fired
now. A yellow V marks that position, including a possible bounce during
flight. A circle appears when the launcher is within 22 units of the mark.
The beam still flies from the actual launcher position.

The bug sweeps horizontally, drops at each edge, and becomes faster with each
completed round, up to a finite cap of 255 units/second before the selected
multiplier. Each hit scores 25 times the round, plus five for each wall
drop since that bug appeared and a consecutive-hit bonus of 0, 5, 10, 15,
then 20 points, capped thereafter. Compare firing early with waiting for a
bounce. The header shows the current value and both bonuses. A hit flashes
the actual award, including any drop during flight.
A missed beam clears the streak
without changing the accumulated score. A hit starts a fresh, higher bug and
shows its award with a short expanding burst. Reaching the defended height
ends the game. These
movement, scoring and progression rules are independently designed.

The beam extends up to 220 logical units behind its tip, clipped at the launch
height. Collision intersects horizontal and vertical relative-motion intervals,
so a bug crossing the beam between frames can still be hit. Physics uses fixed
0.02-second steps, bounded catch-up work and short repeated movement commands.
The display shows score, round, best, streak, readiness, selected speed and
hit rate, with a danger line and warning as the bug descends. Before any shot the hit-rate
function returns 100, thereafter it reports integer `100 * hits / shots`.
Tests cover movement and speed bounds, one-shot gating, moving-target swept
hits and misses, bounded streak bonuses, defeat, help/pause state, difficulty
changes, shot accounting and retained best score.

## GOMOKU — Fivefold

**T** at setup starts six tactics exercises. T advances and R retries.
**H** offers a move. **V** reveals immediate wins for each side, even when
one square serves both players. Try position 3 for a crossing fork or 5 for
competing wins. The opening objective earns credit once. Undo permits another
line of play. Puzzle results stay separate from match totals. In setup **D**
and **O** change individual marker colours and avoid a colour clash.

Twenty grid lines enclose **19 by 19 cells**. C cycles Classic, Night and
Paper in setup or during play. Human counters are solid and computer
counters are rings. Both occupy cell centres. U takes play back through
the last human move, including a subsequent reply. A computer opening
is preserved. Z/X and colon/slash are additional movement keys. Coordinates A–S and 1–19, a move count, a cursor
and a last-move marker help the player follow the board. This follows the
observed board/counter convention while retaining newly drawn geometry.

The first-player menu explicitly offers **Y / 1 / Space / Return** for the
human and **N / 2** for the computer. These Y/N labels use the player's
perspective; the historical guide's computer-perspective question reverses
their meaning. **WASD or arrows** move the cursor; **Space or Return** places a
counter. An occupied cell is reported without consuming the turn.

Five or more contiguous counters win on a horizontal, vertical or diagonal
axis; edges never wrap. The complete winning line flashes. A full 361-cell
board with no winner is a draw. **Space after a result** or **R** starts a
rematch with the same first player. **F** reopens the first-player choice.
The session keeps wins for each side and draws. Taking back a finished
game retracts its result. Abandoning an unfinished board scores nothing.

**H** moves the cursor to a suggested cell and explains why. You can
accept it with Space or move elsewhere. Asking for advice never places a
counter and does not enter the move history. The opponent explains its
own decisions after each reply.

The computer takes an immediate win before blocking an immediate human win.
Otherwise it scores empty cells within two positions of existing counters.
It counts distinct cells that could win on the following turn, checking
both ends of each line and stones beyond a single empty space. This lets
it create or block a double threat, even across two broken lines.
The computer weighs its own and opposing threats, contiguous patterns,
open ends and the centre. Equal scores retain
row-major order. An empty-board computer opening goes directly to the centre.
Search is bounded by the 361-cell board and four axes, without recursive or
random search. Tests cover both starters, legal moves, occupied rejection,
all winning axes and overlines, edge handling, tactical priorities,
deterministic fallback, draws, and the winning-line coordinates used for display.
