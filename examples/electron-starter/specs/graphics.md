# Graphics and sound behaviour specifications

SPDX-License-Identifier: BSD-3-Clause

This describes the six independently authored activities after the 10 December
2026 improvements. The initial prototype specifications preceded implementation;
subsequent work uses the documented controls and visible motifs recorded in the
[original-screen comparison](../VISUAL-REVIEW.md). Layouts, drawing procedures,
geometry and sound choices are new. Historical references are observations,
not shipped assets or evidence of exact reproduction. See
[PROVENANCE.md](../PROVENANCE.md) for the development record.

## Shared design

Each source runs independently in full BBCSDL, using 1280 by 1024 logical
graphics coordinates and a 40 by 32 text grid. CLOCK and PIANO use MODE 1.
SKETCH, PATTERNS, ISLAND and PLANETS use MODE 9. Timed input polling accepts either
case for letter controls; Q finishes the activity. State and geometry procedures
are callable independently by native tests. Graphics use BASIC primitives;
there are no external pictures or third-party melodies.

The canonical sources remain standalone. The generated collection supplies
separate menu companions for activity-to-menu return and session continuity;
those packaging transformations are qualified separately from the source
programs. These activities are not qualified for original Electron hardware.

## CLOCK

A standalone launch asks for hours 0–23, minutes 0–59 and seconds 0–59. Return at
the hours prompt selects noon. Other empty, non-digit or out-of-range fields
prompt again. Q leaves the activity. When the
packaged INTRO has a valid session clock, CLOCK restores it and includes time
spent in other activities instead of asking again. R opens time entry; leaving
a valid clock stores its running value for subsequent visits. Unrelated or
invalid shared state is ignored.

1 shows the numbered analogue dial, 2 shows large seven-segment digits and
3 combines the dial with digital time. Space cycles through these views.
4 or R starts a reset. The dial has distinct hour, minute and second hands. Hands include the smaller time units.
Elapsed `TIME` hundredths drive the clock, with fractional hundredths retained
through midnight, signed timer wrap and menu visits. This is a running clock set
by the learner, not an automatic reading of the operating system's wall clock.

The main test interfaces are `FNclockDigits`, `FNclockValid`, `PROCclockSet`,
`PROCclockAdvance`, `FNclockText$`, `PROCclockStore` and `PROCclockRestore`.
The store/restore contract preserves the tick of the last whole second, so
repeated menu transitions do not discard fractions.

## SKETCH

**Space** switches between two sets of controls on the canvas. The default
accepts arrows or WASD, with **F** toggling line and row fill. With cassette
controls, use the arrows to move, **D** for drawing lines and **F** for row
fill. This keeps the two meanings of D separate. **H** opens a guide and a
short drawing exercise. Any key except Q returns to the same picture, including
an unfinished preview.

| Keys | Drawing action |
| --- | --- |
| **1–7** | Choose red, green, yellow, blue, magenta, cyan or white. MODE 9 keeps all seven inks visible alongside the 40-column controls. |
| **0** | Erase by drawing over a mark. This also works with filled shapes. |
| **8** | Move without leaving ink until the next ink selection. |
| **P** | Manually raise or lower the pen. A manually raised pen stays up when ink changes. |
| **J K / N M** | Move diagonally up-left, up-right, down-left or down-right. |
| **+ / −** or **[ / ]** | Set the step to 4, 8, 16, 32 or 64. |
| **L B O** | Anchor a straight line, box or oval. Move the opposite endpoint to size the preview. |
| **Space during a box or oval** | Switch between outline and solid fill. |
| **Enter / X** | Commit the preview as one mark or cancel and return to its anchor. Backspace also cancels. |
| **U / Y** | Undo a mark or redo it with the original geometry and ink. |
| **C** | Clear the picture and discard redo. U restores the cleared picture until a new mark is made. |

The cursor starts at (640,480) with the pen down and step 16. Movement stays
within (64,160)..(1216,800). Row fill uses a horizontal span at each new
endpoint. Existing ink or the frame bounds it on each side. It leaves adjacent
rows alone. For example, press **+ + 6 B K K K Enter** to draw a cyan box.
Press **8 N N 2 F** and then the up arrow to fill a green row inside it.

An explicit shape works with the pen raised. Boxes and ovals require two
nonzero dimensions. A line needs distinct endpoints. Preview, cancelled
edits and pen-up travel consume no slots and keep the redo branch. Each
committed mark occupies one of **512 slots** for endpoints, ink and shape.
A new branch replaces redo. At capacity, new marks are refused before they
can alter the picture. Undo returns to the start of the removed mark.

`PROCsketchKey` and `PROCsketchMove` update state without drawing.
`PROCsketchReplay` redraws stored marks in order before the preview and cursor.
Rebuilding the canvas prevents trails on software renderers that ignore XOR.
The art tests check the actual pixels around a bounded row fill and compare
the whole canvas after a sequence of edits with a direct drawing.

## PIANO

**Tab** switches keyboards without losing the score. The cassette tour opens
the Electron layout, with 17 chromatic keys `Z S X C F V G B N J M K , L . / :`.
At the initial register these run from A3 to C♯5, with C playing middle C.
O stops recording and P enables it. The default elsewhere is Studio with
13 chromatic keys `A W S E D F T G Y H U J K`, starting at C. N toggles
recording, Z deletes, C clears and P plays or stops.

On either layout, **Return** plays or stops, **?** opens help, **0** clears
and Backspace or Delete undoes the last slot. Arrows or brackets shift the
starting octave within 3–7 for Studio and 4–7 for Electron. The highest key
reaches C♯8, pitch 249. The active key is highlighted where visible.
Playing with recording disabled leaves the score alone.

**2/4/8** selects half, quarter or eighth notes. **Space** enters a rest of
that duration. Each of the last 24 slots retains pitch or rest, octave and
length. New slots displace the oldest when full. Undo cannot recover a
displaced entry. The staff shows pitch class and an explicit octave digit.

**+ / -** changes tempo by 10 BPM within 40–240, initially 150. Each eighth
note lasts `3000 / BPM` centiseconds. Quarter and half notes last two and
four times as long. The active slot stays highlighted throughout its duration.
New tempo takes effect after the current slot. Notes, rests and deletion
interrupt playback. Q silences the instrument. It uses one synthesis channel.
Rests and stop operations flush that voice to zero amplitude without closing
and reopening the mixer. SOUND's 1/20-second durations round upward; each grid
boundary flushes the old voice. Fractional centisecond deadlines avoid
cumulative rounding drift, handle signed TIME wrap, and space notes after a
stalled frame rather than releasing a backlog in a burst.

`PROCpianoRecord`, `PROCpianoStore`, `PROCpianoUndo`, `PROCpianoTempo`,
`PROCpianoPlayStart`, `PROCpianoPlayAt`, `PROCpianoPlayStep`, `PROCpianoSound`
and `FNpianoPitchAt` expose the same score/playback state used by the interactive
loop. `FNpianoTicks` and `FNpianoDuration` express the two clock units explicitly.

## PATTERNS

**Type any two digits** to replace the radial demonstration with a pair
of crossed fans. The first digit leaves the current drawing in place.
**X** or Backspace cancels that digit. The second starts the new drawing
immediately and selects a different six-ink palette. The digits influence
the spread and ripple of the fans, with new random variation each time.
To repeat a particular design exactly, press **Return**.

Try **3 4**, then **P** to pause. **Space** adds one group and keeps the
drawing paused. Use **left/right** to change the spread, **up/down** for
ripple, **M** to remove the mirror half, and **C** to cycle the four palettes.
Both parameters range from 1 to 30. The drawing updates in place, preserving
progress. **V** hides the controls and draws to the edges of the window.
Another V restores the controls. New digit pairs also work in full view.
**P** resumes an unfinished drawing or replays a finished one.

**N** starts another radial design. **R** first reseeds the generator from
TIME. Both restore the controls. The three radial families use quarter turns
about (640,496) in the control view, within radius 336. Left/right changes
the turn increment. Mirroring adds the reflected quarter turns.

`PROCpatternControl` handles the digit buffer and control state.
`PROCpatternGroup` constructs four or eight lines from the group number and
current parameters. It consumes no randomness while drawing, so replaying
groups after a view or palette change preserves their geometry.
The main loop draws four groups between input polls. `PROCpatternAdvance`
caps each call at sixteen groups, and `PROCpatternBatch` uses that limit.
Each finished design holds at **160 groups** until the next action.

The crossed fans and two-key interaction draw on the [observed
workflow](../WORKFLOWS.md). The formulas, palettes, parameter controls,
animation speed and radial alternatives are independent choices.

## ISLAND

An original palm island cycles through day, dusk and night every 36 seconds.
The sky changes every 12 seconds, with moving clouds, a setting sun,
reflections and a crescent moon with stars. 1/2/3 holds the chosen light
while the sea continues. A restores the cycle. P or Space pauses the clock.
B adds a boat. T adds wind, moving the water and swaying the palms. Automatic
gusts in the last third of each cycle are independent of the lighting hold.

`PROCislandSea` redraws a bounded sea region, restores the island/palms and adds
the boat when selected. `PROCislandBoat` retains its bounded repeating motion
API. `FNcoastY` shapes the sand and grass edges; `FNwaveY` gives the base
height of each rendered wave, with an additional component in rough weather.
Full SDL checks and visual inspection cover the resulting scene composition.

## PLANETS

The sphere view shows projected grids, stars and a moon that makes one
orbit in 12 simulated seconds. A mask hides the far moon behind the nearer
globe. Press 1 or 2 to freeze a near or far pass. Up/down tilts the view
in five-degree steps from 0 to 40 degrees. Compare the far pass at the
default 15 degrees with 40 degrees, where part of the moon becomes visible.
G toggles the path. Left/right in either view pauses and steps half a
simulated second. The animation repeats at 48 seconds.

**V** switches to the retained orbit view: four illustrative bodies travel on
flattened ellipses around a central star. Bodies and star are ordered from
farthest to nearest, with stable index ordering for depth ties. Back and front
orbit sections retain their respective drawing order. Neither view is a scale
model of the solar system.

**P or Space** pauses animation. **+ / −** select speeds from 1x to 4x; **R**
resets animation time while preserving view, pause and speed selections. Paused
elapsed time is discarded, avoiding a jump on resume.

`PROCwireProject` applies the selected tilt. The fixed-angle test interface
`PROCwirePoint` preserves the rotated radius and supplies projected coordinates
and depth; `PROCwireSphere` clips drawing to the near hemisphere.
`PROCorbitPoint`, `PROCplanetsUpdate` and `PROCplanetOrder` retain their existing
orbit interfaces. `PROCplanetsAdvance` and `PROCplanetsControl` keep timing and
input testable without graphics.

## Verification

The art suites exercise shape previews, erasing, cursor restoration, fan
generation, sky controls and projection. SDL pixel checks distinguish the
visible, obscured and partly visible moon. Music tests cover both key maps
and mixed rhythmic values. The launcher also exercises shared time.

| Test file | Contract exercised |
| --- | --- |
| [electron-starter-graphics.test.mjs](https://github.com/CrispStrobe/crispbasic/blob/a60b3d68f52ca7f3386a4a6441b17cad634b0712/tests/electron-starter-graphics.test.mjs) | Clock validation/rollover/shared fractions; original sketch bounds; note mappings; symmetry; coast/wave/boat bounds; orbit ordering; sphere projection; planet pause and speed. |
| [electron-starter-sketch.test.mjs](https://github.com/CrispStrobe/crispbasic/blob/a60b3d68f52ca7f3386a4a6441b17cad634b0712/tests/electron-starter-sketch.test.mjs) | Step controls, pen-up motion, retained colours, undo/redo branches, capacity/recovery, and actual native VDU colours during replay. |
| [electron-starter-music.test.mjs](https://github.com/CrispStrobe/crispbasic/blob/a60b3d68f52ca7f3386a4a6441b17cad634b0712/tests/electron-starter-music.test.mjs) | Octave bounds, note/rest/octave pairing, 24-slot retention, deletion, printing toggle, tempo boundaries, playback completion/interruption, stalled frames and timer wrap. |
| [electron-starter-sdl.test.mjs](https://github.com/CrispStrobe/crispbasic/blob/a60b3d68f52ca7f3386a4a6441b17cad634b0712/tests/electron-starter-sdl.test.mjs) | Actual interactive entry points, populated rendered frames, changing piano samples and a note-to-rest transition through the SDL audio mixer. |
| [electron-starter-launch.test.mjs](https://github.com/CrispStrobe/crispbasic/blob/a60b3d68f52ca7f3386a4a6441b17cad634b0712/tests/electron-starter-launch.test.mjs) | Packaged menu companions, return/relaunch, relocated paths and INTRO time reused across activity visits. |

These checks establish the stated modern implementation contracts. They do not
establish historical timing, pixel identity or original-hardware execution.
