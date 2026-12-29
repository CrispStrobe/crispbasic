# CrispBASIC Font

[Live demo](https://crispbasic-font.vercel.app/) ·
[Multiline editor](https://crispbasic-font.vercel.app/run.html) ·
[Standalone screen](https://crispbasic-font.vercel.app/standalone.html) ·
[Cellular automaton](https://crispbasic-font.vercel.app/cells.html) ·
[Courier](https://crispbasic-font.vercel.app/courier.html) ·
[Offline kit](https://crispbasic-font.vercel.app/CrispBASICFont.zip)

CrispBASIC Font runs small BASIC programs during OpenType text layout.
Type a program, apply the font and see its output. The font uses
no Moonotype code, font outlines or runtime. The earlier
[Moonotype adaptation](../font/README.md) remains available separately.

On the hosted playground, WebKit uses HarfBuzz in a background worker to
shape the same TTF and draws its glyph outlines as SVG. It prepares the
four examples once per page visit. Edits take priority over pending examples.
Other browsers and the offline playground use native font layout.

To run the demo offline, unzip the kit and open `index.html` in Chromium.
The kit includes one font in two formats, a worksheet and a command for
multiline programs. Install the TTF. The web pages load the WOFF2 automatically.

### Compatibility snapshot

We checked the 91 execution cases at external corpus revision
`64e4aa67d1ecacaf2d98861adc587adad48c46ba` with Chromium 151.0.7922.34.
The audited TTF (1.690) has SHA-256
`c66d6e7cad781b8afc7a4f5cfeb199bed726ef79d2ea29fd077892070a2babd3`.
HarfBuzz shaped the TTF and Chromium rendered the WOFF2 with JavaScript
disabled. All 91 standalone outputs matched in both tests.

| Mode | Verified cases | What runs |
| --- | ---: | --- |
| Standalone font after compilation | 91 of 91 | The font executes the emitted instructions in one layout. The compiler can resolve literal text and expand fixed loops. |
| Precomputed layout | 0 additional cases | The compiler evaluates the program and the font renders the resulting display instructions. |
| Interpreter | 91 of 91 | The restricted WASM interpreter runs the original program in the editor. |

The [execution set](https://github.com/CrispStrobe/bbcbasic/blob/64e4aa67d1ecacaf2d98861adc587adad48c46ba/qualification/corpus.json)
contains 91 selected programs. Across the wider collection of 1,620
files, 105 ran standalone and matched the pixel reference. The compiler
recognizes bounded program structures and can reject edits outside those
structures. For example, compiled Hofstadter Q uses operands stored in
the font at build time. The raw typing demo supports a smaller language.

Quicksort and counting sort use a sorting network that runs on the original
values. For zig-zag matrices, the font computes diagonal indices and
prints them in row order. For compound durations, it computes quotients
and remainders for the supplied units and prints the nonzero components.
For largest-number concatenation, the font compares repeated decimal
digits and prints the original numbers in the resulting order. For SEDOL
check digits, it multiplies decoded characters by the supplied weights
and reduces the sum modulo ten. Levenshtein distance keeps a rolling row of
edit costs and computes each minimum in the font. The compiler resolves
character equality for the supplied strings and lays out the order of the
updates. Averages/Mode counts equal values during layout and preserves
tied modes. Greatest Subsequential Sum tracks the best contiguous range.
Associative array iteration measures each delimited field during layout
to place the next field on a ten-column boundary. Simple moving averages
keep each window's total in the font and select the formatted decimal
when printing. The binary-tree example uses stable compare-and-swap passes
on the keys to reproduce the in-order traversal. Multisplit checks delimiter
suffixes and advances the field cursor in the font, preserving delimiter
order at ties. Root mean square accumulates squares and rounds decimal digits
in the font. A reusable loop computes the later digits for arrays of up to
16 positive integers from 1 to 10 with a mean square below 100. For string
insertion sort with distinct uppercase initials, the font tests unsorted
records against each output initial and skips gaps in the alphabet. For
Align Columns, the font measures the literal fields, propagates the largest
width across rows, and pads each field to that width. The IBAN example uses
the program's country table and normalized literal records. The font computes
the modulo-97 remainder and compares the resulting check digits. For Twelve
Statements, the compiler supplies all 4,096 assignments and the font checks
each statement separately. It prints the solution and assigns a failure
number to each near miss. Ordered Partitions supplies candidate assignments
in lexical order. The font compares their group counts with the requested
multiplicities and prints the matching partitions. Number Names splits
literal integers into groups of three decimal digits. The font spells out
each group, omits zero groups, and chooses the separators from the remaining
value. For Entropy, the compiler supplies decimal logarithm contributions
indexed by frequency. WIDE counts the characters in a literal of up to
ten ASCII characters, selects and sums the terms, and formats the rounded
result. For Cumulative Standard Deviation, the font squares and sums the
pair differences within each prefix and selects the rounded deviation
from the resulting total and sample count. It accepts up to eight
single-digit samples with distinct first and second values when there
are multiple samples.

[Mix two hex words](https://crispbasic-font.vercel.app/run.html#mix)
or open **mix.bas** offline. Change the offset from `&00000001` to
`&00000002` and press **Run**. The first field changes while the second
retains the original input. Use **Copy for font**, paste into the
standalone screen and press Tab to run the exported line.

The [32-bit compiler](word32.mjs) recognizes the example's procedure,
signed wrap function and hexadecimal print format. It exports both
input words, the addend, all 128 four-bit entries and routing positions
for a rotation of 1–31 bits. The [font](word32.py) adds with carry,
selects one entry from each row, combines adjoining digits across the
rotation boundary, applies EOR and prints two ten-column fields.
The supported pattern covers a single forward transformation. The
compiler checks both complementary shifts and the order of writes
before using these instructions.

[Explore Hofstadter Q](https://crispbasic-font.vercel.app/run.html#q)
or choose **q.bas** offline. Change the last sample from 12345 to 100000.
The term becomes 48157 and the number of decreases becomes 49798.
**Copy for font** exports one line to paste into the standalone screen.

This is a bounded implementation with cached operands. At font build
time, [hofstadter.py](hofstadter.py) walks the recurrence up to 100,000
and stores the two addends for each term in 32-entry pages. Counts use
the total before the page and the additional decreases within the page.
The [compiler](hofstadter.mjs) checks the function body, including both
indices and the RETURN parameter. It emits page and slot addresses for
the requested terms and count. During layout the font selects the
operand pairs, adds decimal digits, propagates carries and removes
leading zeros. Changing the addresses in an exported line changes the
answers without recompilation. This avoids replaying 100,000 iterations
on every edit. It does not provide general recursion or dynamic arrays.

The example accepts a consecutive range of up to 16 terms, one to seven
individual samples and a final count. Indices run from 1 to 100,000.
A sample below 4 returns early and leaves the preceding count unchanged.

The [message demo](https://crispbasic-font.vercel.app/run.html#dispatch)
uses a two-dimensional string table. Change `!Check lights` to
`?Check lights` and press **Run** to switch the punctuation. **Copy for
font** exports the selector, the match keys and every alternative.
The font compares the keys in order and prints the first matching
`WHEN` branch or the `OTHERWISE` fallback.

The [table compiler](text-table.mjs) accepts a read-only table of up to
128 printable ASCII strings and one procedure containing a string
`CASE`. It expands bounded forward and backward loops, resolves table
references, string slices and simple conditions, and sends up to 12,000
instruction and text characters to the font. This path handles the
41-line cumulative verse example. The extra rows use vertical positioning
to keep the glyph outlines within TrueType coordinate limits.

Version 1.611 restores the instruction addresses used before 1.610.
If you exported packed WIDE programs using 1.610, use **Copy for font**
again with the original BASIC source in the updated editor.

The [coin demo](https://crispbasic-font.vercel.app/run.html#coins) counts
ways to make 100 with coins worth 1, 5, 10 and 25. Change `amount%=100`
to `amount%=50` and press **Run**. The result changes from 242 to 49.

The [compiler](coins.mjs) recognizes two specific counting loops, including
the circular table in Count the Coins. It splits the denominations into
two groups and builds a subtotal table for each. The font combines the
groups by multiplying counts for complementary amounts and adding the
products. For large counts it carries at 100,000 between two registers
and pads the lower five digits with zeros. This lets the font print
321,335,886 without storing that number in a single seven-digit register.

Use two to eight increasing positive integer denominations starting at
1 and amounts up to 1,000. In the demo each coin must fit the amount.
The split must leave at most 80 combinations across all subtotals of the
larger coins. Register bounds and a 750-instruction limit also apply.

The [LU demo](https://crispbasic-font.vercel.app/run.html#lu) splits
a two-by-two matrix into lower and upper triangles after a row swap.
Change `b=3` to `b=2` and the last upper entry changes from −1 to −2.
The [compiler](lu.mjs) also recognizes the corpus procedures for
pivoting, elimination and printing. It chooses the permutation from
the literal input and calculates factors to plan integer multipliers,
rounding corrections and field widths. The font computes the entries
using fixed-point arithmetic and reads stored lower entries when
eliminating terms in the upper triangle. Recompile after editing inputs.
This path handles selected nonsingular matrices of order two through
four with integer entries of magnitude up to 32. It rejects unsafe
pivots, out-of-range intermediates and ambiguous rounding.

The [quadratic demo](https://crispbasic-font.vercel.app/run.html#quadratic)
solves `3x² − 8x + 4 = 0`. Change `c=4` to `c=5` and the smaller root
changes from 0.667 to 1.000. The font computes the discriminant,
takes its integer square root by subtracting successive odd numbers
and divides to three decimal places. This path accepts small integer
coefficients with a positive leading coefficient, a perfect-square
discriminant and a nonnegative single-digit result.

For the Problem of Apollonius, the [compiler](quadratic.mjs) reduces
three literal circle records to a quadratic for each tangency direction.
It scales the coefficients to integers and supplies the discriminant
in base four. The font takes the square root one bit at a time, then
calculates the radius and both coordinates before rounding each field.
The compiler rejects unsupported scales and rounding ties.

The [Cholesky demo](https://crispbasic-font.vercel.app/run.html#cholesky)
factors a symmetric matrix into a lower triangle and its transpose.
Change the final input from 29 to 38 to change the last diagonal from
4 to 5. The [compiler](cholesky.mjs) recognizes both row-first and
column-first routines. It calculates the factors to plan square-root
divisors, elimination coefficients, loop bounds and rounding corrections.
The font uses earlier entries in each row to perform the subtractions,
divide exact integer results and assemble five-place decimal fields.
This path handles selected symmetric 2×2 through 4×4 integer matrices
with entries of magnitude up to 255. It requires positive pivots and
supports signed integer factors or nonnegative fixed-point factors
with magnitudes below 20. Recompile after changing the source matrix.

The [great-circle demo](https://crispbasic-font.vercel.app/run.html#distance)
uses the haversine formula. The [distance compiler](distance.mjs) also
accepts the corpus version that computes the length of a three-dimensional
chord. For literal coordinates it evaluates the trigonometric components,
selects a short interval of the chord-to-distance curve and converts each
component to a fixed-point contribution using the tangent at the midpoint.
The font adds these contributions, carries across the decimal point,
rounds and prints the distance. The compiler checks the approximation
error against the rounding boundary. This path supports distances from
1,000 to below 10,000 km with a radius from 6,000 to 7,000 km and
rejects uncertain rounding.

For Mean Time of Day, the [clock compiler](clock.mjs) recognizes the
conversion and averaging functions and turns each literal timestamp into
a pair of fixed-point vector components. The font adds the vectors,
divides the totals, rounds to seconds and prints hours, minutes and
seconds. For example, averaging 23:59:50 and 00:00:20 gives 00:00:05.
This path accepts two to twelve nearby times. It rejects ambiguous
midnight endpoints, register overflow and cases where the approximation
could change the rounded second.

The [calculator compiler](rpn.mjs) recognizes the reverse Polish notation
calculator's tokenizer, stack procedures and operator dispatch. It plans
loop limits, signs, field widths and decimal places using the literal
input. WIDE executes the stack arithmetic and prints each intermediate
stack. The 13 rows end with a power of 65536, a quotient of 0.00012207
and a sum of 3.00012.

Try [calculator.bas](https://crispbasic-font.vercel.app/run.html#calculator)
to use the same operations in individual PRINT expressions with
`@%=&60B`. Change `2/3` to `1/3` and use **Copy for font** again.
This path accepts up to 32 tokens per expression, 12 stack cells and
six-digit integer intermediates. Products need one factor of magnitude
at most 32. Powers accept bases of magnitude up to eight and exponents
from 1 to 12. Division supports a final positive proper fraction,
optionally added to a nonnegative integer, when the rounded decimal
fits the field. Longer programs can exceed the shaper's work limit.

The MatrixBrandy weekday example now uses the manifest's input record.
The [input compiler](input.mjs) validates the date loop and calendar
expressions, binds the date and emits byte arithmetic modulo seven.
The font calculates the weekday and chooses its name. The original source
has a trailing space after the outer `THEN`. CrispBASIC therefore applies
the year adjustment even for a four-digit input. Entering `30,11,2026`
gives November 30, 3926, a Tuesday. Entering `30,11,26` gives November 30,
2026, a Monday. The font matched native BASIC on 120 date variants.

[Solve two equations](https://crispbasic-font.vercel.app/run.html#solve) uses
the [row reduction compiler](linear.mjs) with the existing 1.590 font.
The example represents `x + 2y = 11` and `2x + 3y = 18`. Read the answers
in the last column. Change 18 to 19 to see the solution change from
(3, 4) to (5, 3).

For Reduced Row Echelon Form, the compiler checks the elimination routine
and traces the integer matrix to schedule row swaps and signed additions,
check bounds and preserve BASIC's negative zero formatting. The font
executes those arithmetic operations on all columns in WIDE scratch cells.
Recompile after changing coefficients because the pivot schedule can
change. The supported matrices have at least two rows, at least as many
columns as rows, at most 16 cells and a pivot of +1 or −1 in each
successive column after row swaps. We compared 25 variants of the
right-hand side against native BASIC.

In 1.580, Old Russian Measure of Length uses two arithmetic instructions.
The font divides the amount by the destination scale, then multiplies by
the source scale. It formats each result to nine significant digits in a
field at least 14 columns wide. We compared all 1,859 combinations of
integer amounts from 0 to 10 and the 13 [scale factors](target.json)
with native CrispBASIC. To convert three metres to centimetres, try

```basic
@%=&90E
PRINT 3/0.01*1
```

The [vector and FFT compiler](transforms.mjs) and [font lookups](transforms.py)
add two cases in 1.570.

* Quaternion uses signed dot products for the rows of the multiplication
  matrix. The font accumulates up to four products per field and can take
  the square root for a vector length. Components must be integers from
  −7 to 7. [Edit the vector example](https://crispbasic-font.vercel.app/run.html#vectors)
  to try different components.
* Fast Fourier Transform takes eight binary samples. The compiler orders
  the samples and emits instructions for three stages of complex addition,
  subtraction and rotation. The font computes the eight frequency bins
  and formats the real and imaginary parts to six significant digits.

We checked all 256 binary inputs against native CrispBASIC. All 2,048
formatted output pairs matched, as did 20 signed quaternion variants.
To compare the FFT with an independent direct transform, run
`CRISP_FONT_CORPUS=/path/to/bbcbasic node --test experiments/basic-type/transforms.test.mjs`
after building the font.

The [display compiler](display.mjs) and [font lookups](packed_display.py)
add four cases in 1.560.

* Coloured Text and Inverse Video set foreground and background separately.
  Each printed cell inherits both settings during shaping. COLR and CPAL
  supply the same 16 colours as the interpreter preview.
* Spiral Matrix accepts sides from 1 to 10. The compiler expands the edges
  into unit moves and loop indices. The font tracks the two coordinates,
  places each number at its TAB position and returns to column zero.
* Element-wise Operations accepts matching matrices of up to 32 entries
  with operands from 0 to 9. The font combines operand pairs for addition,
  subtraction, multiplication, division and powers and prints the result
  to nine significant digits. Division requires a nonzero divisor.
  The compiler checks the array traversal and formatting routines before
  using these instructions.

For the first two rows we checked the TTF display bytes against the
interpreter and compared WOFF2 pixels in Chromium with page JavaScript off.
For the interpreter we compared 86 results with saved expectations and five
with native CrispBASIC. See [the audit instructions](#run-the-external-corpus-audit).

The compiler packs bounded PRINT loops that multiply operands from 0 to 15.
The font computes each product. It also executes the Collatz recurrence
from integer seeds 1 to 128, counting each step until the value reaches 1.
FizzBuzz encodes each candidate once. Font lookups test divisibility by three
and five and select the two label fragments or display the candidate.
The Primes example uses font lookups to test possible divisors.
The bounded Fibonacci example advances seed pairs in the font up to
10, 100, or 1,000. The small-array sort compares and exchanges up to five
values from 0 to 15 during layout.
Recursive factorial accepts arguments from 0 to 10 and multiplies the
live decimal digits during layout.

### Paired shaping benchmark

The 1.690 TTF ran these seven programs.
Each cell gives the median CPU time in milliseconds and fuel, rounded
up in units of 4,096 HarfBuzz operations. The test checked the displayed
answers before timing 405 interleaved runs per font with instrumented
HarfBuzz 15.1.0. CrispBASIC starts from compiled instructions. The other
fonts start from their benchmark source strings. These measurements
exclude BASIC compilation, font loading and drawing pixels.

| Program | CrispBASIC Font | Ferristype | Moonotype |
| --- | ---: | ---: | ---: |
| Squares 1–5 | 0.696 / 1 | 0.742 / 3 | 0.730 / 3 |
| FizzBuzz to 15 | 1.429 / 2 | 1.940 / 13 | 1.798 / 12 |
| Fibonacci below 1,000 | 0.673 / 1 | 1.738 / 8 | 1.558 / 6 |
| Primes to 20 | 1.614 / 3 | 3.380 / 24 | 3.067 / 13 |
| Recursive factorial of 10 | 0.652 / 1 | 1.851 / 12 | 1.966 / 8 |
| Sort five numbers | 1.094 / 1 | 2.659 / 22 | 2.399 / 13 |
| Collatz from 27 | 0.305 / 1 | 5.867 / 36 | 3.494 / 16 |

Timings vary with the machine and system load. CrispBASIC Font used less
fuel and had a lower median CPU time on all seven programs in this run.
Other jobs were active during this run.
Packing pairs of letters reduced the FizzBuzz instruction stream from
166 to 106 characters. The font still checks both divisors for each
candidate and expands the selected labels during layout.
All seven compiled programs also matched the expected
pixels in Chromium with page JavaScript disabled.

## Pictures and games

[Draw coloured chords](https://crispbasic-font.vercel.app/run.html#curves)
with **curves.bas**. Change both occurrences of `3*a` to `2*a` and press
**Run**. Use **Copy for font** and paste the full line into the standalone
screen to draw it without JavaScript.

For these MODE 8 drawings the compiler evaluates the loop and trigonometry,
splits each line into runs of up to four pixels and records the direction
and minor-axis steps. OpenType substitutions choose each stroke and ink.
Positioning lookups place them on a 640 × 512 canvas. The editor retains
the original odd and even graphics coordinates for **Save .vdu**.
Use `GCOL 0,n` with n from 0 to 7, absolute MOVE and DRAW inside
0–1279 by 0–1023, and up to 16,000 encoded symbols before the terminator.

[Plot a data series](https://crispbasic-font.vercel.app/run.html#chart)
or open **chart.bas** offline. Change the third reading from 35 to 72,
press **Run**, then use **Copy for font** and paste into the standalone
screen. Press Tab to draw the graph. The **VDU** download retains the
original commands, including half-pixel coordinates.

The [chart compiler](chart.mjs) recognizes the example's fixed axes,
origin, colours and array loop. Supply two to ten consecutive integer
x positions in 0–9 and readings from 0 to 180 with at most one decimal
place. Adjacent readings may differ by up to 128 screen pixels after
scaling. The vertical tick interval can be 10, 20, 30, 60 or 90.
Change both the start and the step of the vertical grid loop together.

The compiler selects a relative stroke for each interval. The
[font](chart.py) scales the original readings, places the strokes,
and expands each tick into a labelled grid line. A new graphics-text
screen uses white paper for legible black labels. The preview and font
use the same 5 × 7 digits and a two-pixel square pen. These are rendering
choices for this editor. The audit compares the font with a separate
renderer driven by the interpreter's VDU bytes.

[Draw a kite](https://crispbasic-font.vercel.app/run.html#plot) or open
**plot.bas** offline. Change line 80 from `PLOT 21,700,300` to
`PLOT 5,700,300` to turn the dotted spine into a solid line. Press
**Run**, then **Copy for font**. Paste into the standalone screen and
press Tab. **VDU** saves the original graphics commands for replay.

The [compiler](plot.mjs) accepts `CLS` followed by absolute `PLOT k,x,y`
or `VDU 25,k,x;y;` commands with even literal coordinates from (0,0) to
(1278,1022). Use 4, 20 or 68 to move, 5 or 6 for solid lines, 21 or 22
for dotted lines and 69 or 70 for points. The second drawing code in
each pair inverts the pixel. Inversion requires disjoint bounding boxes
or boxes meeting at a shared endpoint. Solid lines support reduced
integer steps up to 24 pixels per axis. Dotted lines run horizontally,
vertically or diagonally at 45 degrees for an even number of pixels.
The compiler allows 4,096 encoded instructions and operands in total.

The compiler splits lines at lattice points and tracks shared endpoints.
The [font](plot.py) combines four coordinate fields, places reusable
stroke outlines and switches shared vertices to black when instructed.
The byte check reads placed command glyphs. A separate browser check
compares the drawing against an integer line renderer fed by the
interpreter's VDU bytes. This tests the editor's graphics convention,
including alternating dots, against the exported font.

[Draw linked rings](https://crispbasic-font.vercel.app/run.html#orbits)
or choose **orbits.bas** in the offline editor. Change the first radius
from 49 to 32 and press **Run**. Use **Copy for font**, paste into the
[standalone screen](https://crispbasic-font.vercel.app/standalone.html)
and press Tab. The same font draws the rings with page JavaScript disabled.

The [bitmap compiler](bitmap.mjs) recognizes bounded midpoint circle
and Bresenham line procedures. It checks the update equations, point order
and colour calls. The drawing uses a 200 × 200 canvas with a white
background selected by the [VDU 23,22 mode flag](https://www.bbcbasic.co.uk/bbcwin/manual/bbcwin.pdf#page=397).
The RGB channels each accept 0 or 255. Shapes must fit without clipping.
The [font builder](bitmap.py) generates tables of relative pixel offsets
for radii 1–96 and short integer line segments. For a longer line the
compiler splits the displacement at lattice points. Both components
of the reduced displacement must fit within ±12. Each segment excludes
its final point, which the compiler adds once at the end of the line.

During layout, the font expands the selected offsets and applies the
origin and ink. Positioning lookups add the origin coordinates to each
offset. The renderer needs colour font support and kerning. The export
includes blank padding for the shaping engine's expansion limit.
The compiler budgets up to 1,200 points, reserving 4 + 8 times the radius
for each circle. The editor uses the resulting glyph positions to emit
VDU commands, including repeated points where sections meet.

[See the standalone greyscale bands](https://crispbasic-font.vercel.app/standalone.html#ramps)
or [edit the BASIC program](https://crispbasic-font.vercel.app/run.html#ramps).
Change `band%+1` to `band%+2` to double the number of bars. Change the
two counts in the `IF` condition to reverse different bands.

This is a bounded graphics operation. The compiler recognizes the two
nested loops in [ramps.bas](examples/ramps.bas) with four bands, a
power-of-two bar count from 2 to 64 and an exponent offset of 0, 1 or 2.
It exports ten characters, including the direction and count for each
band. OpenType substitutions expand each pair into a row of coloured
rectangles using a lookup table of integer grey levels. The font resets
the horizontal position after each row. At 20 px the image is 640 × 512
pixels. The renderer needs COLR/CPAL support and kerning enabled.

The editor reconstructs graphics commands from the shaped rectangles
and offers them as a VDU download. Plain text output is empty. The
browser audit compares the standalone drawing with CSS rectangles
positioned and coloured from the interpreter's VDU bytes.

The standalone screen has an editable contour that runs with JavaScript
disabled. The cellular automaton supports rules 0–255 on an initial row
of up to 21 cells, with up to 24 output rows. The page encodes the rule,
seed and row count. The font computes every subsequent row using each
cell's three neighbors and treats cells beyond the ends as zero.

Courier is a small parcel-delivery game. The page records up to 24 moves
and encodes them directly as WIDE instructions. The font replays those moves,
checks collisions and draws the board. The optional first-person view
casts three rays through the same map and uses the distances to draw wall
heights. Undo removes the last input from the replay.

## Use CrispBASIC Font in a document

1. Install [CrispBASICFont.ttf](https://crispbasic-font.vercel.app/CrispBASICFont.ttf)
   and fully quit and reopen your document editor. If the first line still
   shows source, check the selected family and restart the editor once more.
2. Open the [worksheet](https://crispbasic-font.vercel.app/CrispBASIC-Worksheet.docx).
   The first green line should display **42**.
3. On the empty green line type `PRINT;9*8`, press Return and type `PRINT;2+3*4`.
   You should see **72** and **14**. The **BASIC line** style continues on each new paragraph.

In your own document select a line of BASIC and apply **CrispBASIC Font**.
Switch back to a regular font to edit the code. The [examples](https://crispbasic-font.vercel.app/CrispBASIC-Examples.docx)
show the source and result together.

### Run a multiline selection on macOS

Extract the [offline kit](https://crispbasic-font.vercel.app/CrispBASICFont.zip)
and keep the files together. This command uses Node.js 22 or later.
Type the following program in a document using an ordinary font.

```basic
FOR I=1 TO 3
  PRINT ;I*I
NEXT
PRINT "Done"
```

Select all four lines and double-click **Run-Selection.command** in Finder.
The bundled WASM interpreter runs locally and opens **1**, **4**, **9** and
**Done** on separate lines in a new document. Edit the original and run
the selection again to update the result. A dialog collects program input.
Use the browser editor for graphics.

The independent **Apply-CrispBASIC-Font.command** shortcut applies the
font to a single selected line. These expressions run during text layout.

| Source | Display |
| --- | --- |
| `PRINT;6*7` | `42` |
| `PRINT;12*12` | `144` |
| `X=12:Y=13:PRINT;X*Y` | `156` |
| `FOR I=1 TO 9:S=S+I:NEXT I:PRINT ;S` | `45` |
| `A=255:B=7:PRINT ;A DIV B;",";A MOD B` | `36,3` |
| `PRINT;2+3*4` | `14` |
| `A=8:B=5:PRINT;A*B` | `40` |
| `FOR I=1 TO 5:PRINT;I;:NEXT I` | `12345` |
| `PRINT "Hello BASIC"` | `Hello BASIC` |
| `print ; ( 2 + 3 ) * ( 4 - 1 )` | `15` |
| `print “MixEd  text”` | `MixEd  text` |
| `for i = 3 to 7 : print ; i ; : next i` | `34567` |

The [font builder](build.py) uses the same [OpenType rules](layout.py)
for the TTF and WOFF2. Both start automatically through
required ligatures (`rlig`). It can execute 240 statement steps per
paragraph with ten registers (`A B C I J N S T X Y`), byte arithmetic
(0–255), conditions, nested loops and text output. Use a colon between
statements. Pressing Return starts a fresh program. Each extra output row
needs a blank line of space below the paragraph.

Each tick saves the FOR counter and limit in one lookup. All ticks share
the lookups that remove consumed arithmetic operands. The font uses
16,220 substitution subtable references out of a budget of 16,383.

Try `FOR I=1 TO 119:A=I:NEXT I:PRINT ;A`. This uses all 240 steps and
displays **119**. To avoid a pause on each edit, type in a regular font
and apply CrispBASIC Font to the whole selection when ready.

In a desktop editor on macOS we verified this loop, expressions, register
assignments, a conditional, quoted text and two rows of output. In the
1.680 desktop check, `FOR I=1 TO 9:S=S+I:NEXT I:PRINT ;S` displayed **45**
with zero, one, two, three, four or eight ordinary spaces after `PRINT`.
Use ordinary spaces when typing. A pasted nonbreaking space (U+00A0)
can produce `ERR` when you apply the font directly. On macOS, select the
line and run **Apply-CrispBASIC-Font.command**. It changes each U+00A0 in
the selection to a narrow nonbreaking space (U+202F), including inside
quoted text, then applies the font. The saved source retains that change.
We verified **42**, **45** and **A B** after reopening the test document.
If even `PRINT;6*7` shows boxes after installation, save your work, quit
the editor completely and reopen it.
The variable division example above displayed **36,3**.
The compiled inverse video example displayed both colours. The compiled
vector example displayed lengths 5 and 3.74165739 and dot product −10.
The `WIDE` instructions and `A$` string operations can produce blank output,
`LIMIT` or `ERR` in this editor. For these cases run the original BASIC
source through **Run Selection**, or use the browser for compiled instructions.

The editor disables `rlig` and selects `grun` in the same font. This
executes 64 steps at a time so the editor can pause and resume execution.

## Try the standalone font

Open `.build/basic-type/standalone.html` in Chromium. Keep `CrispBASICFont.woff2`
in the same directory. This example uses only HTML and CSS. Click the
output to edit the single line of source in an ordinary font.

```text
S=0↵FOR I=1 TO 4↵S=S+I↵PRINT ;S↵NEXT I
```

Change `TO 4` to `TO 6`. Press Tab or click outside the screen. CSS applies
CrispBASIC Font again and the browser draws six running totals. Copying gives
you the source. Reloading resets the demo.

### Statement and line separators

For a compact one-line program, use the [BBC BASIC colon convention](https://www.bbcbasic.co.uk/bbcwin/tutorial/chapter02.html).
This example takes exactly 240 steps and prints 119. The FOR header and
final PRINT each take one step. The assignment and NEXT each run 119 times.

```text
FOR I=1 TO 119:A=I:NEXT I:PRINT ;A
```

A colon in a quoted string stays literal. A colon after REM stays in the
comment. To end a comment or represent a physical BASIC line in the font,
use any of the four visible line symbols below. The compiler emits ↵.

| Symbol | Code point | Meaning in the font |
| --- | --- | --- |
| `:` | U+003A | Next statement on the same BASIC line |
| `↵` | U+21B5 | New BASIC line |
| `⏎` | U+23CE | New BASIC line |
| `␤` | U+2424 | New BASIC line |
| `␊` | U+240A | New BASIC line |

Unicode names these [return symbols](https://www.unicode.org/Public/UCD/latest/charts/nameslist/2300/)
and [control pictures](https://www.unicode.org/Public/UCD/latest/charts/nameslist/2400/).
The font assigns their BASIC meaning. The [Unicode line breaking rules](https://www.unicode.org/reports/tr14/)
require a break for U+2028 LINE SEPARATOR. Real line breaks can split font
execution. In a .bas file or the runner, use ordinary newlines.

## Running a program

Open `.build/basic-type/run.html` in Chromium, type or open a multiline
`.bas` file and press **Run** or **Ctrl/⌘ + Enter**. The first example runs
when the page opens. Editing clears the preceding result. Each run starts
with fresh state. Return adds a line in the editor.

```basic
total%=0
FOR i%=1 TO 5
  total%=total%+i%
NEXT i%
PRINT "Total = ";total%
```

The right pane contains the text `Total = 15` followed by a newline.
Select it, press **Copy** or use **Save .txt**. **Save .bas** saves the
source separately. Output appears when execution finishes.
**Font** is the default engine. It runs the compiled instructions during
shaping. Changing engines is explicit. A font error never triggers an
interpreter run.

### Supply numbers before export

Open [portions.bas](https://crispbasic-font.vercel.app/run.html#portions)
and change **Program input** from `23,5` to `32,6`. Press **Run** to get
five items per person and two left over. **Copy for font** includes the
numbers in the exported text. The font performs the division and remainder
when the text is displayed. Change the answers in the editor and export
again to use different inputs.

In byte mode each top-level `INPUT` reads one line of comma-separated
integers from 0 to 255. An optional leading prompt appears in the output.
The calendar example also supports a date validation loop and larger
year inputs. Use Interpreter mode for interactive reads, string input,
`GET` or other input loops.

### Try colour in Font mode

Open the [colour example](https://crispbasic-font.vercel.app/run.html#colours)
or choose **colours.bas** in the offline editor. Change the text and press
**Run**. Use **Copy for font** and paste the encoded line into the
[standalone screen](https://crispbasic-font.vercel.app/standalone.html).
Press Tab to see the font paint the rows. The display needs a renderer
with OpenType colour and kerning support.

The compiler accepts printable ASCII strings, held PRINT lines and
constant loops with step 1. Set both colours before the first PRINT,
or start with `MODE 8` for white ink and set the background explicitly.
Foreground indices range from 0 to 15 and background indices from 128
to 255. Version 1.600 preserves the first 16 background colours and
adds 112 entries using the interpreter preview's RGB mapping.

Open the [palette demo](https://crispbasic-font.vercel.app/run.html#palette)
and replace the three spaces in the first PRINT string with `ABC`.
The same white letters appear over each of the first 32 swatches.
The compiler expands the loops and the font selects each cell's
background and foreground during layout.

**Save .vdu** keeps the colour commands. **Copy** and **Save .txt**
give you plain text.

```basic
COLOUR 128
COLOUR 15
PRINT "Light on dark ";
COLOUR 143
COLOUR 0
PRINT "Dark on light"
```

### Interpreter mode

Select **Interpreter · WASM** for broader BASIC support. It runs the
restricted CrispBASIC interpreter in a local worker. The font displays
the resulting text using an embedded copy of its alphabet with all
execution rules removed. This prevents WebKit from running the output a second time. The editor accepts plain
`.bas` files and Russell-tokenized `.bbc` files. Opening a binary file
decodes it into editable BASIC. **Save .bas** saves the decoded text.

For `INPUT` or `GET`, expand **Program input** and enter responses before
pressing **Run**. The editor ends the final response with a newline.
Each run has a 30-second deadline and a 64 KiB display output limit.
**Stop** cancels the worker. There is no persistent interpreter session.
**Copy for font** is unavailable in Interpreter mode.

All 48 examples run in **Font**, **Precomputed layout** and **Interpreter**.
Choosing another example keeps the current engine. The selector test checks
all 144 pairings with the supplied input. In Chromium it compares the text
and canvas image against the interpreter. In Safari 26.2 we compared the
text and number of painted pixels. This check covers the built-in examples.
The separate 91-program corpus measures standalone exports.

**Save .vdu** preserves the original display bytes, including graphics commands.
The canvas previews lines, points, filled rectangles and basic colours.
It approximates display modes, palette and text placement. A byte match
does not guarantee an identical picture. **Save .txt** saves the text pane.

### Precomputed layout

Select **Precomputed layout** to evaluate a program with known inputs
in the compiler. The [evaluator](specialize.mjs) handles a bounded subset
of arrays, routines, loops and DATA. It can bind supplied numeric INPUT
records and evaluate arrays of up to 16,384 cells. The font receives the
resulting text or drawing instructions. For example, **Copy for font** exports `PRINT 42` for
`PRINT ;6*7`. In Font mode the exported program is `PRINT 6*7` and the
font performs the multiplication. The audit counts these modes separately.

### Font mode

Choose [sequence.bas](examples/sequence.bas) and press **Run**. Starting from
1, 2 and 4, the next three terms are 7, 13 and 24. Edit the initial values
and run again. For a standalone test, use **Copy for font**, paste into
[the standalone screen](https://crispbasic-font.vercel.app/standalone.html)
and click outside it. Each addition runs in the font. The compiler rotates
the three memory addresses so it can reuse the oldest cell for each new sum.

In **Examples**, choose [sets.bas](examples/sets.bas) and press **Run**.
Change `%0110` to `%0111` and run it again. Red joins the cool colours
and the last line changes from `No overlap` to `Shared colours`. Each
label has one bit in an eight-bit set. The compiler sends the mask,
bit index, label and separator for each candidate. The font tests bits,
applies AND, OR, EOR and NOT, and prints separators between selected
labels. A power set must fit on one 144-column line.

[change.bas](examples/change.bas) uses three denominations. For 27, the
font takes two tens, a five and two ones and displays `TTF..`. Edit the
argument to either function call to change the amount. The compiler
bounds the number of attempts. WIDE compares the remainder and subtracts
each denomination before printing its token. The Roman numeral encoder
uses the same operations.

Run [sort.bas](examples/sort.bas), change `>` to `<` in the IF, and run it
again. The six values now run from 105 down to −7. The compiler expands
the two FOR loops into pairs of array indices. The font compares the
original signed numbers and swaps them in memory. Up to ten cells in
the range −999 to 999 fit, with 512 instructions including output and END.
The same instructions support bounded bubble, insertion, shell and
stooge sort procedures. Heap and pancake sort also use a cursor stored
in the font. A comparison can move the cursor, and a later instruction
can check its current value before swapping two cells. The compiler
enumerates possible moves. The font takes the path chosen by the values.
For recognized whole-array quicksort and counting sort routines, the compiler
uses the same ascending compare-and-swap schedule as insertion sort. Counting
sort also checks that the original values fall within the supplied bounds.

In [switches.bas](examples/switches.bas), multiples of two and three flip
a lamp. Numbers 6 and 12 flip twice and stay dark. Change the final test
to `IF NOT lamps%(i%)` to see the other six. The compiler groups independent
NOT operations by index. The font processes each flip and decides which
labels to display. This supports up to 256 Boolean cells, 4,096 expanded
loop body operations and 8,192 encoded symbols before the end marker.

[weights.bas](examples/weights.bas) assigns each letter a rank and a
weight. The compiler looks up ranks in literal text. The WIDE font
compares successive ranks and adds or subtracts each weight. WIDE can
also compare numeric lists in order and filter indices by comparing
prefix and suffix sums.

These are bounded source patterns. Array sizes and literal inputs
must be known at compile time. For binary search, the compiler lists
the possible addresses at each probe distance. The font chooses the
address and compares the key. String comparisons for duplicate removal
and common paths use character pairs, including padding past the end of
the shorter string.

On **Copy for font**, sort, sets and switches become a single line of
private-use characters. Paste the entire line into the
[standalone screen](https://crispbasic-font.vercel.app/standalone.html)
and click outside it. Keep the BASIC source for editing. These programs
need the compiler to generate the encoded line.

Try [countdown.bas](examples/countdown.bas) for `WHILE…ENDWHILE` and
`REPEAT…UNTIL`. The compiler uses a private loop counter and an IF test
for each loop. The font checks the condition before each WHILE iteration
and after each REPEAT iteration.

For a longer program, select **diamond.bas** and press **Run**. Its two
nested loops and conditionals take five batches. Each batch gives the
font another 64 steps. The status line shows progress between batches.
Press **Stop** to discard the current run. Editing the program also
cancels it. The next run begins from the first line.

```text
    *
   ***
  *****
 *******
*********
 *******
  *****
   ***
    *
```

For a positioned display, load **screen.bas** from the Examples menu and
press **Run**. The font computes the coordinates of two diagonals. The
runner draws both and overwrites their intersection with an O. Copying
or saving gives you the final screen, including leading spaces.

```text
  GRID
 *   *
  * *
   O
  * *
 *   *
```

**Copy for font** puts a compiled program on the clipboard after a successful
run. Paste it as one unwrapped line in a layout engine with contextual
alternates and kerning enabled, then apply CrispBASIC Font. The underlying text
remains the program. Try this with **triangle.bas**. Programs using `CLS` after the first instruction
or two-argument `TAB` need the runner to apply their cursor events. **Copy for font**
checks that the program can run in one standalone layout. For longer
programs use **Copy** or **Save .txt** in the output pane.

### Signed arithmetic with WIDE

Open [balance.bas](examples/balance.bas) in the examples menu. A first
line of `REM WIDE` selects the decimal compiler. Native CrispBASIC reads
this as a comment, so you can run the same file in both environments.

```basic
REM WIDE
balance%=-12500
FOR i%=1 TO 10000
  balance%=balance%+1
NEXT i%
PRINT ;balance%
PRINT ;i%
```

The first line of output is `-2500`. The second is `10001`, the value of
the loop counter after the final NEXT. To try the standalone font, paste
this single line into the screen in `standalone.html` and press Tab.

```text
WIDE:A=-12500:FOR I=1 TO 10000:A=A+1:NEXT I:PRINT ;A:PRINT ;I
```

| Capability | Byte mode | WIDE |
| --- | --- | --- |
| Integers | 0 to 255 | −9,999,999 to 9,999,999 |
| Registers | Ten | Three data registers plus I and J |
| Arithmetic | Addition, subtraction, multiplication, DIV, MOD | Addition, subtraction, literal multipliers |
| Control flow | Nested FOR, IF, END | Two nested FOR levels, one active IF, END |
| PRINT | Text, numbers, cursor moves | Text, numbers and semicolons |
| Standalone step ceiling | 240 | 4,096 internal instructions |
| Runner step ceiling | 4,096 | 4,096 |

Try [ledger.bas](examples/ledger.bas) for a signed balance, two nested loops
and a conditional label. Its three output lines are `Owed: -275`,
`Owed: -25` and `Paid: 225`. To test the branch directly in the font,
change the sign of A in this encoded program.

```text
WIDE:A=-325:IF A<0 THEN:PRINT "Owed: ";:PRINT ;A:ELSE:PRINT "Paid":ENDIF
```

WIDE also has 16 scratch cells called MA through MP. The compiler uses
these for bounded recurrences and matrix and vector products. In a raw
line, use `MA=A` to store, `A=MA` to load, and `A=A+MA` or `A=A-MA`
to combine values. This example displays 1750000.

```text
WIDE:A=1250000:MA=A:A=3000000:A=A-MA:PRINT ;A
```

In raw WIDE, `M(B)=A` stores a value using B as a zero-based address,
and `A=M(B)` reads it. B must be between 0 and 15. The font stops if
an address is out of range. The 4,096-instruction ceiling is also subject
to the shaper's operation budget, so a short source that loops many
times can reach the shaper limit first.

The general WIDE compiler maps data names to A, B and C. Temporary values also occupy
these registers. Multiplication by a literal on the right becomes doubles
and adds or subtracts. Comparisons use a signed difference unless the
right side is zero. Every intermediate result must fit the signed range.
Only one IF can be active at a time. Both inline and block IF are accepted.

Loops use one read-only counter name per depth, mapped to I and J.
The outer loop starts at 0 or 1 and the inner loop starts at 1.
Both need STEP 1 and a literal end from the start through 9,999,998.
Raw WIDE instructions include `A=-1234`, `B=A`, `A=A+B`, `A=A-I`,
`A=A+A`, `A=A+1`, `A=A-1`, `FOR I=1 TO 10`, `NEXT I`, `IF A<0 THEN`,
`ELSE`, `ENDIF`, `PRINT ;A` and `END`. Use one PRINT per item and a trailing
semicolon to keep the current row. Each quoted character takes one dispatch.
The raw font needs a leading `WIDE:`. Use the runner for source validation.

**Execution limits depend on the text shaper.** The 10,000-iteration
example fits because the font recognizes the entire increment loop and
adds its count in one operation. An ordinary loop evaluates each body
instruction and NEXT separately. A short source line can exhaust the
shaper's work allowance before reaching 2,048 instructions. The runner
can resume in 64-step batches. Copy for font tests a single standalone
run with the bundled shaper. Other applications can impose different
limits.

### Small tables and procedures

Open [tables.bas](examples/tables.bas) in the editor.

```basic
DIM city$(2), count%(2)
city$()="Oslo","Lima","Tokyo"
count%()=7,12,16
FOR i%=0 TO DIM(city$(),1)
  PRINT city$(i%);": ";count%(i%)
NEXT
PRINT "Total: ";SUM(count%())
```

The [compiler](lower.mjs) turns a simple read-only table loop into a
counted loop with a condition for each index. The font tests the index
and runs the selected statements. Use **Copy for font** to get the
encoded program.

Try [stock.bas](examples/stock.bas) to change a numeric array through a
procedure. The example adds two to each bin, prints the new quantities
in three right-aligned columns and reports the total. The font executes
the additions. Each written element needs a register.

- Declare one or two dimensions with literal bounds, up to 32 elements
  per array. A whole-array initializer supplies a literal for each element.
  String elements are read-only. Numeric writes use fixed indices or
  bounded loop counters. A new numeric array starts with zeros on its
  first element assignment.
- Table loops require fixed bounds within 0–31, STEP 1 or STEP -1 and
  a straight-line body of assignments, PRINT or a second loop. For
  writes, reverse iteration and nested loops the compiler expands
  each iteration into instructions. This expansion has a budget of
  128 table iterations per program. The normal register and instruction
  limits also apply.
- Use DIM with a constant axis, SUM, SUMLEN and MOD(array())^2.
  The dot operator accepts initialized constant vectors and matrices of
  compatible shapes. A matrix product emits a sum of products per cell.
  Array initializers with negative numbers, vector dot products,
  descending vector loops and product accumulators can select WIDE
  automatically. The editor updates its limits on Run.

### Functions, procedures and LOCAL

Open [polynomial.bas](examples/polynomial.bas) and press **Run**.

~~~basic
DIM weights(2)
weights()=5,-2,3
PRINT "Value = ";FNvalue(weights(),4)
END

DEF FNvalue(a(),x)
LOCAL k%,total
FOR k%=DIM(a(),1) TO 0 STEP -1
  total=total*x+a(k%)
NEXT
=total
~~~

The result is `Value = 45`. Change the argument 4 to 5 to get
`Value = 70`. The [inliner](inline.mjs) binds the array and the argument,
then the compiler resolves each fixed index. The WIDE font evaluates
each multiply and add. A literal multiplier becomes doubles and adds.

Functions accept numeric parameters and whole arrays. Numeric functions
must finish with one result expression. Procedures can print, update array
parameters and assign scalar RETURN parameters before copying them back.
Use an unconditional assignment for each numeric RETURN result. Routine
bodies must declare all names or receive them as parameters. Calls may
nest up to 16 levels. Numeric recursion is unsupported.

Try [basket.bas](examples/basket.bas). A routine can reserve a private
array with `LOCAL prices%()` followed by `DIM prices%(2)`. Each call gets
its own array. The compiler resolves the indices and the font computes
the sum and product. The example prints `Basket: 57`.

### Characters and strings

Open [alphabet.bas](examples/alphabet.bas) to see the font choose a
character on each loop iteration. In the BASIC editor, use

~~~basic
FOR code%=65 TO 90
  PRINT CHR$(code%);
NEXT
~~~

For the standalone font, paste this encoded line into the demo.

~~~text
FOR I=65 TO 90:PRINT CHR$I;:NEXT I
~~~

The font maps the counter value to its printable ASCII character each
time it reaches PRINT. Change the bounds to 97 and 122 for lowercase.
Computed CHR$ works in byte mode for codes 32 to 126 and 163 (`£`). A BASIC apostrophe
inside PRINT starts a new output row.

For known text, the [compiler](strings.mjs) can resolve concatenation,
LEN, ASC, CHR$, LEFT$, RIGHT$, MID$ and INSTR. It uses one-based string
positions. [labels.bas](examples/labels.bas) passes two literal strings to
a function with local text variables. The encoded program contains
PRINT instructions with the resulting labels. **Copy for font** lets
you inspect that form.

Open [letters.bas](examples/letters.bas) for a string that changes at runtime.
The font stores one mutable string separately from the numeric registers.
The editor maps the chosen BASIC name to `A$`. In the standalone demo try

~~~text
A$="":FOR I=0 TO 5:A$+=CHR$65+I:NEXT I:PRINT A$;":";LEN(A$)
~~~

The result is `ABCDEF:6`. Change the final counter value to 9 for
`ABCDEFGHIJ:10`. In byte mode, initialize with `A$=""`, set a character
with `A$="X"`, or append one using `A$+="X"` or `A$+=CHR$I`. Each raw
write accepts one printable ASCII character or `£`. The compiler splits longer
literal assignments into individual writes. LEN, PRINT and subsequent
assignments read the stored characters across branches, loop iterations
and batch boundaries. The capacity is 24 characters. Overflow fails the run.

Other string assignments must be unconditional and known when compiling.
A loop from zero to the upper bound of a literal string vector can pass
its elements to a string procedure, including a scalar RETURN parameter.
The compiler also handles small string routines with literal string
arguments, local offsets and conditional results. A procedure can update
a string RETURN argument in a top-level call. A recursive string function
must have a single argument that gets shorter on each call and fit the
16-call limit. Internal ASCII delimiters are allowed. The display accepts
printable ASCII and `£`. The audit marks programs whose text is resolved
during compilation.

### Numeric output

In a BASIC file, `PRINT 42` uses the default ten-column field.
`PRINT ;42` prints just the digits. Use `PRINT 1,20,300` for an
aligned row. A semicolon selects compact output until a comma restores
field formatting. A trailing semicolon keeps the next PRINT on this row.
The [formatter](print.mjs) aligns commas when the column or its alignment
is known. It also handles constant SPC counts, one-argument TAB at a
known column and literal changes to @% for supported fields.

The raw font keeps its existing compact `PRINT A` syntax. The compiler emits
`PRINT ,A` for a padded field in either backend. The font determines
the number of spaces from the value at execution time, including the
minus sign in WIDE.

### Command line

Use a file or `-` for stdin. By default stdout contains the final screen
with LF line endings. A failed run writes a diagnostic to stderr, returns
a nonzero exit code and discards partial output.

```sh
node experiments/basic-type/run.mjs experiments/basic-type/examples/diamond.bas
printf 'PRINT ;6*7\n' | node experiments/basic-type/run.mjs -
node experiments/basic-type/run.mjs --emit-font experiments/basic-type/examples/triangle.bas
printf 'PRINT ;6*7\n' | node experiments/basic-type/run.mjs --specialize --emit-font -
node experiments/basic-type/run.mjs --vdu experiments/basic-type/examples/screen.bas > screen.vdu
node experiments/basic-type/run.mjs --interpreter --vdu experiments/basic-type/examples/curves.bas > curves.vdu
node experiments/basic-type/run.mjs --interpreter --input answers.txt quiz.bbc
printf '23,5\n' > portions.txt
node experiments/basic-type/run.mjs --input portions.txt --emit-font experiments/basic-type/examples/portions.bas
```

`--emit-font` checks that the program finishes in one standalone font run
and fits the standalone display. The earlier `--emit-grid` flag remains an alias.
The command emits one font text run with no
trailing newline. `--vdu` returns
the binary display stream before screen rendering, using CR LF for a line
break, byte 12 for clear and bytes 31, x, y for an absolute cursor move.
Use a file for these bytes as coordinates can include control characters.

With `--interpreter` the same restricted WASM engine as the editor
accepts text or tokenized BBC BASIC, including from stdin. `--input FILE`
supplies raw input bytes exactly as saved. This mode preserves output
on error, reports diagnostics on stderr and forwards QUIT exit codes.
Timeout returns 124 and the output limit returns 125. Use `--vdu` for
graphics and control codes. The interpreter cannot use `--emit-font` or
`--specialize`. Combining those two flags exports a precomputed layout.

## Build and try it

From the repository root, using Python 3.13, run

```sh
python3.13 -m venv .build/type-venv
.build/type-venv/bin/python -m pip install -r experiments/basic-type/requirements.txt
.build/type-venv/bin/python experiments/basic-type/build.py
.build/type-venv/bin/python experiments/basic-type/test_font.py
.build/type-venv/bin/python experiments/basic-type/test_exchange.py
.build/type-venv/bin/python experiments/basic-type/desktop_sample.py
.build/type-venv/bin/python experiments/basic-type/test_desktop.py
```

This builds both font formats, the example documents and the live preview. For the offline runner
and CLI, use Node.js 22 or later and run these additional commands.

```sh
npm run build:wasm
npm ci --prefix experiments/basic-type
npm run build --prefix experiments/basic-type
npm test --prefix experiments/basic-type
npm run test:browser --prefix experiments/basic-type
```

To package the demos, font files, licenses and examples after the build,
run `python3 experiments/basic-type/archive.py`. Extract
`.build/CrispBASICFont.zip` and open START-HERE.txt.

The browser check uses an existing Chromium installation. Set
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to its executable if necessary.
Keep the generated files together, including all license notices.

For the live preview, open `.build/basic-type/index.html` in Chromium.
Edit a program, press Return to add lines, or switch between examples.
Reset restores the current example. The calculation preview uses the compact TTF.
The multiline preview uses the browser WOFF2. Use the fonts only for text
you want to execute.

To stage the public demo after building, run
`python3 experiments/basic-type/archive.py --site .build/font-site` with
a fresh output directory. Publish only the contents of that directory to
the `gh-pages` branch. It includes the ZIP, demo files and license notices.

With the native interpreter built (`npm run build:native`), set
`CRISP_FONT_NATIVE=1` on the Python and npm test commands to compare the examples with
CrispBASIC. The Node tests compare the Font examples byte for byte with the
native VDU stream. Python tests check characters, rows and advances in both
font formats. The Chromium test compares the pixels of the compiled triangle
in WOFF2 with the same four rows rendered as plain text.

### Run the external corpus audit

Use a separate Git checkout with the [external corpus manifest](../../AUDITING.md)
at `qualification/corpus.json`. Build the font and install the Node dependencies
as above. From the CrispBASIC root run

```sh
npm run build:wasm
node experiments/basic-type/audit.mjs /path/to/bbcbasic font-check --browser
```

Each run writes a new JSON file in the corpus checkout's `.build` directory.
Choose a fresh label for each run. Candidate selection and classification
use the existing external audit helpers. The font audit also decodes
Russell-tokenized files with CrispBASIC's interpreter decoder. Acorn and
invalid UTF-8 files stay in the totals as encoding exclusions.

By default, the audit runs each nonempty compiled program in batches and
tries one standalone layout. For a faster standalone audit, add
`--python .build/type-venv/bin/python`. This checks the single layout in
native HarfBuzz and runs the JavaScript batching path only for programs
that need screen replay or fail the single layout. It compares exact VDU bytes with any manifest
expectation and checks the 144 × 48 screen. `--wasm` additionally runs every
completed font program in the bounded CrispBASIC WebAssembly interpreter, including
programs outside the curated list. `--browser` includes that comparison and
checks the standalone WOFF2 against reference text or graphics in offline Chromium
with page JavaScript disabled. Without either flag no reference interpreter
runs. This audit measures the font subset independently of native code
generation. Each refusal records the first diagnostic encountered.

For an independent check of Interpreter mode, run the following command.
It opens the offline editor in Chromium, supplies the curated inputs and
compares each downloaded VDU stream byte for byte with the manifest.
Use `--native` only with trusted scripts. It runs scripts missing saved
expectations in native CrispBASIC for comparison. Without the flag these
scripts are reported as unverified.

~~~sh
node experiments/basic-type/audit-host.mjs /path/to/bbcbasic interpreter-check --native
~~~

To measure precomputed layouts separately, try the programs that failed
ordinary compilation and check their output against the interpreter run.
This optional audit uses the built TTF and WOFF2.

~~~sh
node experiments/basic-type/audit-specialized.mjs /path/to/bbcbasic layout-check /path/to/bbcbasic/.build/interpreter-check.json --browser --python .build/type-venv/bin/python
~~~

For a searchable offline report, run the following command. The optional
second file enables the new and lost completion filters. Both audits must
use the same revision and source digests.

~~~sh
node experiments/basic-type/report.mjs /path/to/bbcbasic/.build/font-check.json /path/to/bbcbasic/.build/font-previous.json --hosted /path/to/bbcbasic/.build/interpreter-check.json
~~~

Add `--specialized /path/to/bbcbasic/.build/layout-check.json` to include
the precomputed layouts. Omit `--hosted` for a font-only report. Interpreter results require a
matching revision, manifest and curated source hashes. Open the new HTML
file next to the first JSON file. The report includes
private paths, diagnostics and output. Keep it with the corpus.

## What runs where

### Font engine in the editor and CLI

[runner.mjs](runner.mjs) uses CrispBASIC's [compiler parser](../../src/compiler/index.mjs).
It accepts numbered or unnumbered source, maps scalar names such as
`total%` to the ten numeric registers, and emits extra assignments for
nested arithmetic. Those assignments occupy registers and execution steps.
The compiler retains a physical source line for each instruction.

The host shapes the complete program with the generated TTF using the
WebAssembly build of HarfBuzz supplied by harfbuzzjs. The font's GSUB rules
perform arithmetic, branching, loops and printing. The host checks completion,
reads character and cursor glyphs and verifies line advances. It decodes the
VDU stream and renders the screen as text with substitutions disabled.
This makes output available to the clipboard, screen readers and shell
pipelines. Compiler diagnostics
include source locations. Execution or display limits can fail the whole run.

### Live preview and standalone font

The textarea holds ordinary multiline source. The editor replaces each
newline with ↵ (U+21B5) and copies the result to one text node. The glyph
substitution rules recognize ↵ as a line boundary. This keeps registers
and loops alive across lines even though browsers can shape separate
paragraphs independently. The editor never evaluates BASIC.

To use the font without JavaScript, put the encoded program in one
unwrapped text run. The following example draws 15.

```html
<style>
  @font-face { font-family: "CrispBASIC Font"; src: url("CrispBASICFont.woff2"); }
  .output {
    font: 20px/1 "CrispBASIC Font";
    font-feature-settings: "rlig", "kern";
    letter-spacing: 0;
    white-space: pre;
    min-height: 32em;
  }
</style>
<pre class="output">S=0↵FOR I=1 TO 5↵S=S+I↵NEXT I↵PRINT ;S</pre>
```

The font draws only the output. The underlying text is still the encoded
source, including when copied or read by a screen reader. Output rows
extend below the normal line box. Reserve space for them in the layout.

## Byte mode instructions and limits

[target.json](target.json) defines the limits shared by the compiler and
font generator. The runner accepts a subset of CrispBASIC and lowers it
to uppercase font instructions separated by ↵. For example, this source

```basic
side%=12
IF side%*side%>=100 THEN PRINT "BIG" ELSE PRINT "SMALL"
```

produces one text run

```text
A=12↵Y=A*A↵IF Y>=100 THEN↵PRINT "BIG"↵ELSE↵PRINT "SMALL"↵ENDIF
```

and prints `BIG` followed by a newline.

- Ten numeric registers `A B C I J N S T X Y` start at zero. The compiler
  requires assignment before reading a name, including on both paths after
  a branch. It reserves spare registers for intermediate results.
- All numeric values must be unsigned integers from 0 to 255. The font
  evaluates `+`, `-`, `*`, `DIV` and `MOD` directly. Integer division and
  remainder accept a variable divisor. A zero divisor produces `ERR`.
  Multiplication, division and remainder run left to right before addition
  and subtraction. The compiler handles parentheses and lowers integer
  powers with literal exponents 1–8 to repeated multiplication.
  Try the [greatest common divisor example](https://crispbasic-font.vercel.app/run.html#gcd).
  It uses `A MOD B` to update the remainder until the divisor reaches zero.
- `PRINT` accepts double-quoted printable ASCII and `£` with doubled quotes for a literal quote
  and numbers. Semicolons separate items. A trailing semicolon suppresses
  the newline. See [numeric output](#numeric-output) for field widths.
- `FOR I=1 TO 8` saves its own limit. Loops can nest with distinct counters
  and step 1. `NEXT` increments before testing, so the final increment
  must fit in a byte. The compiler checks the optional counter on `NEXT`.
- The compiler accepts inline and block `IF`. In raw font instructions, put `IF A<B THEN`,
  optional `ELSE` and `ENDIF` on separate lines. Up to four levels can nest.
  Comparisons support `=`, `<>`, `<`, `>`, `<=` and `>=`. The compiler also
  accepts a numeric condition and compares it with zero.
- Sequential output fits 144 columns and 48 visible rows. Colour output
  supports 32 rows. The plain text transcript
  can retain one final empty CRLF after row 48. In the runner, `CLS`
  clears the screen and homes the cursor. Use
  `PRINT TAB(column,row);"X";` to overwrite a cell. Coordinates start at
  (0,0) in the upper left and end at (47,15). The text screen does not scroll.
  The font emits cursor events for the host to replay. Standalone layout
  only draws sequential output.
- Separate source statements with newlines or colons. `REM` comments end at a
  physical newline. `END` stops execution.

Byte mode has 240 standalone steps. The editor and CLI can run up to 64
batches, or 4,096 steps. The runner reports an error and discards buffered
output if the program needs more time. Each step executes at most one
instruction and drains up to four queued output items. A number, character,
newline or clear takes one item and a cursor move takes two. Long strings,
loop iterations and temporary assignments spend additional steps.
The raw preview can show LIMIT for unfinished work or ERR for malformed
instructions. It lacks the runner's source checks and can display partial
results. Supply numeric answers before export. The standalone font cannot
ask for more input during layout. The byte machine lacks floating point,
GOTO and a general procedure stack.

## Implementation

[letters.py](letters.py) draws the pixel outlines. [build.py](build.py)
generates OpenType rules with fontTools. Pending, executed and working
copies of each token have separate glyph IDs. Each step copies a statement
into working glyphs, reads registers through mark filtering, reduces
arithmetic ligatures, then updates registers or queues output. A false IF
marks skipped tokens as executed up to the matching ELSE or ENDIF. Each FOR
stores a counter identifier and a saved limit at its header. NEXT rewinds
executed tokens up to the nearest active loop anchor, restoring any skipped
branches for the next iteration. The final pass expands
numbers into digits, selects a shifted outline for each row and uses GPOS
to move back to the left margin. Lookup indices share serialized rules
across steps to keep the font small.

[string_bank.py](string_bank.py) reserves one glyph per runtime character
when the byte program uses string instructions. A write looks for the
first free cell. A read maps each occupied cell to the corresponding
printable token. LEN counts occupied cells with a filtered context match.

### WIDE execution

[wide.mjs](wide.mjs) lowers the parsed program to decimal instructions.
[wide.py](wide.py) builds the additional lookup tables in the same font.
The lexer fuses instruction patterns into opcodes. One opcode at a time
has a live glyph that serves as the program counter. Each loop depth has its own frame and remaining
count. A false test advances to the instruction after ELSE or ENDIF. Each callable block runs up to 16 dispatches.
The machine stops at an explicit END or an implicit final stop instruction.

Eight decimal digits store each register in ten's complement, with the
highest digit reserved for sign extension. Mark filters isolate source
and destination digits from interleaved registers. The font computes
carries and borrows from low to high and checks the signed range after
each operation. PRINT snapshots a register before converting it to text.

For a loop whose entire body is a single increment or decrement by one,
the font updates both the destination and I by the loop count. This
optimization preserves overflow detection because each update is monotonic.
A loop containing PRINT or other operations takes the ordinary path.

### Resuming execution

Standalone layout uses the OpenType feature `rlig`. The runner disables
`rlig` and enables `grun`, which uses the first 64 steps of the same
execution rules and skips the lookup that draws diagnostic messages. This leaves an explicit status glyph
between the output and the machine state. A printed string such as "LIMIT"
is ordinary data.

On `busy` or `wideBusy`, the runner appends the output bytes to a private buffer and
passes the remaining glyphs back to HarfBuzz using the font's private-use
character map. U+F4000 reopens the default output queue.
WIDE uses the private code point for `wideResume` to restore the head and
output position. Each following code point
encodes a glyph ID relative to U+F4000. Registers, pending and completed
instructions, loop frames and queued print items all survive. The host
keeps the glyph order intact, even when a batch ends between the two
coordinates of a cursor move. These glyph IDs are local to the font build.

`createExecution(font)(source, filename)` returns a generator. Each
`next()` runs a batch and yields the cumulative step count if more work
remains. On completion it returns the final text or VDU bytes. The browser
schedules each continuation with a timer so Stop can cancel the next
batch. The CLI drains the same generator synchronously.

The original code, alphabet and generated fonts use the repository's
[BSD-3-Clause license](../../LICENSE).
