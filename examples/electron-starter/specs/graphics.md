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

Each source runs independently in full BBCSDL, using MODE 1, 1280 by 1024 logical
graphics coordinates and a 40 by 32 text grid. Timed input polling accepts either
case for letter controls; Q finishes the activity. State and geometry procedures
are callable independently by native tests. Graphics use BASIC primitives;
there are no external pictures or third-party melodies.

The canonical sources remain standalone. The generated collection supplies
separate menu companions for activity-to-menu return and session continuity;
those packaging transformations are qualified separately from the source
programs. These activities are not qualified for original Electron hardware.

## CLOCK

A standalone launch asks for hours 0–23, minutes 0–59 and seconds 0–59. Empty,
non-digit and out-of-range entries are rejected; Q cancels entry. When the
packaged INTRO has a valid session clock, CLOCK restores it and includes time
spent in other activities instead of asking again. R opens time entry; leaving
a valid clock stores its running value for subsequent visits. Unrelated or
invalid shared state is ignored.

The display combines digital `hh:mm:ss` with an analogue face, minute ticks and
distinct hour, minute and second hands. Hands include the smaller time units.
Elapsed `TIME` hundredths drive the clock, with fractional hundredths retained
through midnight, signed timer wrap and menu visits. This is a running clock set
by the learner, not an automatic reading of the operating system's wall clock.

The main test interfaces are `FNclockDigits`, `FNclockValid`, `PROCclockSet`,
`PROCclockAdvance`, `FNclockText$`, `PROCclockStore` and `PROCclockRestore`.
The store/restore contract preserves the tick of the last whole second, so
repeated menu transitions do not discard fractions.

## SKETCH

WASD or arrows move an exclusive-or cursor within (64,160)..(1216,800).
The pen starts down, the cursor at (640,480), and the movement step at 16.
**+ / −**, with **[ / ]** aliases, select steps 4, 8, 16, 32 or 64.
**P** lifts or lowers the pen; **1–3** choose white, cyan or yellow. The lower
control strip shows the palette, selected ink and pen state.

Up to **512 strokes** retain their start, end and original colour. Pen-up
movement and attempts to move beyond an already reached boundary add no stroke.
**U** removes the latest stroke, returns the cursor to its start, and redraws
all earlier strokes in their original colours. It preserves current pen and
ink settings. **Y** redoes the removed stroke with its original endpoints and
ink. Pen-up travel and changed settings retain redo; a new ink stroke discards
the redo branch. **C** clears the drawing and redo while preserving cursor and settings.
When full, pen-down movement is refused without painting unrecorded ink; the
message offers undo, clear or pen-up travel. Empty undo is harmless.

`PROCsketchMove` retains the existing coordinate/`sketchMark%` contract;
`PROCsketchKey` changes state without drawing. `PROCsketchUndo`, `PROCsketchRedo`,
`PROCsketchResetPicture` and `PROCsketchReplay` implement bounded history and
redrawing. The graphics cursor is removed before edits and restored afterwards.

## PIANO

`A W S E D F T G Y H U J K` plays thirteen chromatic notes from C to the next C.
**[ / ] or left/right** choose a starting octave from 3 to 7, initially 4.
Eight white and five black keyboard keys show their computer-key labels and
highlight the latest note. The sound pitch is `53 + 48*(octave-4) + 4*index`;
index 12 is labelled as the following octave's C. `FNpianoPitch(index)` keeps
the octave-4 convenience interface; invalid indices or octaves return -1.

The two-row score retains the latest **24 notes or rests**, together with each
note's octave. **Space** inserts a silent eighth-note rest. Adding another slot
drops the oldest entry. **Z**, Backspace or Delete removes the last retained
entry and stops playback; it does not restore an already discarded oldest
entry. **N** toggles note printing: sound still
plays while printing is off, and the existing score remains. Staff placement
shows pitch class, with an explicit octave digit beneath each note. It is an
illustrative musical sketchbook, not full conventional multioctave notation.

**P** plays or stops one pass through the score. **+ / -** (with **=** as an
increase alias) changes tempo in ten-BPM increments, bounded to **40–240 BPM**.
Each slot is an eighth note, lasting `3000 / BPM` centiseconds. The default is
150 BPM, preserving the previous 200 ms spacing. Original keystroke timing is
not recorded. A drawn flag identifies each note's duration, and rests have a
separate symbol. The active score slot stays highlighted for its full duration,
including the last slot; playback then clears the highlight and silences the
voice. Tempo changes take effect after the current slot.

Live notes, rests and deletion interrupt playback. **C** clears the score and
stops sound while preserving tempo and octave; Q also silences it. Notes use
one immediately flushed synthesis channel, so this is not a polyphonic piano.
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

Each seeded design uses eightfold symmetry: reflections and quarter turns
around (640,496), within radius 336. Each batch draws at most sixteen segment
groups, then returns to input polling; a complete image contains 160 groups.
**N** starts another pattern; **R** reseeds from TIME and starts again. Completed
images remain until another is requested. Batch progress stays visible.

`PROCpatternPoint`, `PROCpatternMirror`, `PROCpatternInit` and
`PROCpatternBatch` retain the bounded geometry and progress interfaces.
The particular patterns and controls remain our independent design.

## ISLAND

A small solid sand-and-green island with three curved palms sits beneath a cyan
sky and above dark-blue moving water. Filled palm fronds and sea texture follow
observed scene motifs; silhouettes, coordinates, cloud/sun details and animation
formulas are independently drawn. Historical scene composition is not claimed
to be reproduced exactly.

Elapsed time moves the short wave strokes. Automatic rough periods add another
wave component and more strokes. **T** toggles additional wind; automatic rough
weather may still occur when this manual override is off. **P or Space** pauses
animation time. **B** toggles an optional sailing boat, initially hidden. This
boat is an optional new element, not part of the observed historical scene.

`PROCislandSea` redraws a bounded sea region, restores the island/palms and adds
the boat when selected. `PROCislandBoat` retains its bounded repeating motion
API. `FNcoastY` shapes the sand and grass edges; `FNwaveY` gives the base
height of each rendered wave, with an additional component in rough weather.
Full SDL checks and visual inspection cover the resulting scene composition.

## PLANETS

The default view shows **three rotating wire spheres** of different sizes.
Latitude and longitude curves are projected with a fixed tilt; only segments
on the near hemisphere are drawn, with breaks where a curve passes behind the
sphere. A circular outline and masked overlaps reinforce depth. The broad wire
sphere motif follows provisionally attributed historical stills; the new scene
is not an identified reconstruction of their sequence.

**V** switches to the retained orbit view: four illustrative bodies travel on
flattened ellipses around a central star. Bodies and star are ordered from
farthest to nearest, with stable index ordering for depth ties. Back and front
orbit sections retain their respective drawing order. Neither view is a scale
model of the solar system.

**P or Space** pauses animation. **+ / −** select speeds from 1x to 4x; **R**
resets animation time while preserving view, pause and speed selections. Paused
elapsed time is discarded, avoiding a jump on resume.

`PROCwirePoint` preserves the rotated radius and supplies projected coordinates
and depth; `PROCwireSphere` clips drawing to the near hemisphere.
`PROCorbitPoint`, `PROCplanetsUpdate` and `PROCplanetOrder` retain their existing
orbit interfaces. `PROCplanetsAdvance` and `PROCplanetsControl` keep timing and
input testable without graphics.

## Verification

| Test file | Contract exercised |
| --- | --- |
| [electron-starter-graphics.test.mjs](https://github.com/CrispStrobe/crispbasic/blob/5d1a7848438ccc736d338f9b48a8e694724b0eaa/tests/electron-starter-graphics.test.mjs) | Clock validation/rollover/shared fractions; original sketch bounds; note mappings; symmetry; coast/wave/boat bounds; orbit ordering; sphere projection; planet pause and speed. |
| [electron-starter-sketch.test.mjs](https://github.com/CrispStrobe/crispbasic/blob/5d1a7848438ccc736d338f9b48a8e694724b0eaa/tests/electron-starter-sketch.test.mjs) | Step controls, pen-up motion, retained colours, undo/redo branches, capacity/recovery, and actual native VDU colours during replay. |
| [electron-starter-music.test.mjs](https://github.com/CrispStrobe/crispbasic/blob/5d1a7848438ccc736d338f9b48a8e694724b0eaa/tests/electron-starter-music.test.mjs) | Octave bounds, note/rest/octave pairing, 24-slot retention, deletion, printing toggle, tempo boundaries, playback completion/interruption, stalled frames and timer wrap. |
| [electron-starter-sdl.test.mjs](https://github.com/CrispStrobe/crispbasic/blob/5d1a7848438ccc736d338f9b48a8e694724b0eaa/tests/electron-starter-sdl.test.mjs) | Actual interactive entry points, populated rendered frames, changing piano samples and a note-to-rest transition through the SDL audio mixer. |
| [electron-starter-launch.test.mjs](https://github.com/CrispStrobe/crispbasic/blob/5d1a7848438ccc736d338f9b48a8e694724b0eaa/tests/electron-starter-launch.test.mjs) | Packaged menu companions, return/relaunch, relocated paths and INTRO time reused across activity visits. |

These checks establish the stated modern implementation contracts. They do not
establish historical timing, pixel identity or original-hardware execution.
