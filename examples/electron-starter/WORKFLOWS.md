# English cassette observations and design brief

On 10 December 2026 we ran the English UEF image of the Introductory Cassette
as an external **black box**. We advanced the tape, typed commands and keys on
an emulated Electron, and inspected the displayed results. See
`validation/electron-starter-workflows-20261210/observe.cjs` in the repository
for exact inputs and `frames.json` for hashes. The adjacent gallery shows
only our new BBCSDL programs. The
[User Guide, chapter 4](https://www.acornelectron.co.uk/ugs/electron/acorn_computers/ug-english/chapter004_eng.html)
is additional context. These notes describe one archived image, without
claiming that all physical releases agree.

## Visible behaviour to support

| Program | What we could see or do in emulation | Direction for the new activity |
| --- | --- | --- |
| INTRO | Answer a tape motor question, watch a welcome, press Space, see a 15-name index, practise Escape, see a 24-hour example, enter hours, minutes and seconds and choose whether to move on. | Make following that index possible. Keep fast access to everything. Explain the next step before the first activity, teach the return key and offer time entry. Simulated motor and loading delays would serve no purpose here. |
| KEYBOARD | After the instructions, experiment with lock state, then use a keyboard map to find a character. A wrong Space is identified by name. Individual times and the running average are part of the lesson. | Teach modifiers and measure attempts. Use a keyboard that matches the learner's computer. |
| SKETCH | Start with Space. Arrows move, seven numbers select inks, 8 moves without a mark, 0 erases. D and F change drawing and filling. C clears. | Provide equivalent tools with visible modes and a way back from a mistake. |
| PIANO | Space opens two rows of playable keys. C plays middle C. Up/down change register. O hides notation, P enables it. A played melody accumulates on the stave. | Add a switchable two-row instrument. Preserve composition, score editing and playback. |
| DODGEMS | The cassette shows nested tracks with gaps at the middle of each side. Its instructions describe single versus double lane changes depending on speed. | Keep our own street map and routes. Make speed affect manoeuvring and make the consequences clear. |
| BIORHYTHMS | Enter two sets of day/month/year fields. 1 February 1980 to 2 March 1988 gives 2,952 days. Space reveals a plot with a marked reference day. | Show dates and elapsed time, offer inspection of the curves. Keep this a maths exercise. |
| CLOCK | Escape from the face brings up four choices. Hands, digits, both or a reset with three fields. The time advances during display changes. | Allow immediate switching without losing time, plus a readable dial and enlarged digits. |
| GOMOKU | The setup lets the user cycle board and piece colours, accepting each with Return. The controls include Z/X and colon/slash. | Offer colour choices and alternate keys with distinguishable markers on our own board. |
| MESSAGE | Identifies five upcoming demonstrations and asks for a side change without rewind. Space advances. On this archive a sequential read can lead into GREETER. | Make the turn interactive and show where the guided tour goes. Keep the four book exercises accessible separately. |
| PATTERNS | Instructions describe two successive number keys to request the next design. | Allow two-digit input alongside direct manipulation. |
| MARSLANDER | The cassette labels Z/X as rotation. The guide specifies Y/X. An unpowered descent ends with impact speed and score. | Accept both left keys and retain our own flight model. |
| BUGZAP | The intro explains the descending target, scoring and Z/X plus Space. | Keep the familiar controls and independently designed scoring. Offer a short ten-try challenge. |
| ISLAND | Palm trees over a small island with animated water. | Add wind, day, dusk, night and a boat to our own scene. |
| PLANETS | Overlapping gridded bodies, a field of stars and a moving smaller object. | Use an original star field, overlapping grids and a moon. Let users freeze and inspect the effect of tilt on occlusion. |
| BYE | A retrospective and product page leads via Space to a centred farewell. The farewell stayed on screen during further key presses. | Reflect on the visit, offer a coding idea, then hold a closing screen with an obvious return path. |
| GREETER | After a question about the visitor's day, it asks for a name, learns a greeting for that person and invites another visitor. | Remember several visitors, let the learner change or forget replies. |
| RIVERGAME | The opening explains both banks, boat and unsafe pairings. Figures and procedure traces appear during play. | Keep the independently drawn journey, optional hint and undo. |
| TURTLE | Starts north at (1,1) on a numbered grid. Forward 3, right 90, forward 5 ends at (6,4) facing east. Pen up leaves a gap, pen down marks the next move. | Provide a 30 × 20 grid and the five observed movement and pen spellings alongside short commands, a route hint and independent free drawing. |
| SOLVER | Starts on a similar grid. Loading maze 1 puts the cursor at (4,2). A sequence of turns and moves goes around a wall to the finish at (6,14). We could also cross a wall and overwrite part of it. | Allow a turtle walk through our own editable mazes. Report the cell ahead, block movement through walls, undo steps and compare the walk with a shortest path. |

## Replay a short example

The book exercises are described in Masoud Yazdani,
[*Start Programming with the Electron*](https://archive.org/details/addison-wesley-start-programming-with-the-electron),
Addison-Wesley, 1983, chapter 6, p. 46 for the maze example. At the historical
SOLVER prompt we typed `PROCGETMAZE(1)` and used movement commands. We saw
additional layouts with 2 and 7. Our solver uses its own three layouts and
interactive steps.

In our TURTLE, select `GRID` first (automatic on the book tour). Enter each
of the following lines with Return. These are user inputs tested on the
original and in the new activity.

```text
PROCFORWARD(3)
PROCRIGHT(90)
PROCFORWARD(5)
PROCPENUP
PROCLEFT(90)
PROCFORWARD(3)
PROCPENDOWN
PROCFORWARD(2)
```

Check for a gap from (6,4) to (6,7), then a mark ending at (6,9). In the new
version use `Z` to undo the last move. The alias parser accepts just these
five procedure names and literal arguments where required.

We do not deduce algorithms, exact timings, full grammars, physics or AI from
these screens. We did not list, disassemble or port the programs. The new
activities use independent words, artwork, music choices, rules and code.
