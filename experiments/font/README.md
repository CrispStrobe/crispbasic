# CrispBASIC in a font

Type a single BASIC line and the font draws the output below it. The browser
only needs HTML, CSS and the WOFF2 file. Editing the line runs it again.
Copying the text copies just the source. The output is drawn as glyphs and
is unavailable to screen readers.

```basic
FOR I=1 TO 5:PRINT ;I*I:NEXT I
```

## Try it locally

Use Node.js 24.10 or later, npm and Git. From the repository root run

```sh
npm ci --prefix experiments/font
npm run build --prefix experiments/font
npm test --prefix experiments/font
```

Open `.build/crispbasic-font/index.html` in Chromium. Click the first line
to edit it or choose another example. The entire folder works offline.
Its TTF and WOFF2 files contain the same interpreter. Keep the license files
with them when sharing the folder.

To compare the examples and test cases with a local native CrispBASIC build,
run `npm run build:native` at the repository root, then
`CRISP_FONT_NATIVE=1 npm test --prefix experiments/font`.

## Embed a program

```html
<style>
  @font-face {
    font-family: CrispBASIC;
    src: url("CrispBASIC.woff2") format("woff2");
  }
  .basic {
    font: 20px/1.32 CrispBASIC, monospace;
    font-feature-settings: "calt", "curs";
    white-space: pre;
    letter-spacing: 0;
    min-height: 8em;
  }
</style>
<pre class="basic" contenteditable="plaintext-only" spellcheck="false">PRINT "The answer is ";6*7</pre>
```

Keep each program in a single text run. Line wraps, styling inside the source
or a fallback font can split it. Leave enough height for the output since
it takes no layout space. The demo uses palette 1 for dark backgrounds.
Shaping engines impose work limits. Long loops may run out of fuel.

## Language boundaries

This is an experimental interpreter for a small subset of CrispBASIC.
Use uppercase keywords, spaces between words and colons between statements.
Each line starts with fresh variables.

- Assign integers and double-quoted strings with `=` or `LET`. Variable names
  are case-sensitive. The suffixes `%` and `$` are part of the name and
  carry no type checks.
- Use parentheses, `+`, `-`, `*`, `DIV`, `MOD`, `ABS(...)`, `LEN(...)` and
  `STR$(...)`. Integers have up to ten decimal digits. Use nonnegative
  operands for `DIV` and `MOD` since the engine rounds division down.
- `PRINT` joins values with semicolons. A final semicolon holds the line open.
  Numbers always print compactly, as in native `PRINT ;42`. String literals
  support printable ASCII without embedded double quotes.
- Use `FOR … TO … STEP … : … : NEXT`, `WHILE … : … : ENDWHILE` and
  `REPEAT : … : UNTIL …`. The counter after `NEXT` is optional and unchecked.
  Avoid relying on the counter's value after a loop.
- One inline `IF … THEN … ELSE …` may end a program. Use a numeric test
  or a single comparison with `=`, `<>`, `<`, `>`, `<=` or `>=`. Use `REM`
  for a trailing comment and `END` to stop.
- Line numbers, jumps, procedures, floating point, graphics and I/O beyond
  printing are outside this subset. Invalid or unsupported source can produce
  a different result or diagnostic from native CrispBASIC.

## Implementation and credits

The lockfile pins [Moonotype](https://github.com/Cherry/moonotype/tree/1648899c7e644957523b0bd2d895709741de22bd)
by James Ross. The build patches a temporary copy of its generator.
[The patch](moonotype.patch) changes the lexer, hooks in the BASIC rules,
and sets the font name and palette. [basic.ts](basic.ts) generates OpenType
substitutions that recognize BASIC keywords, distinguish assignment from
comparison, identify loop bodies and translate PRINT lists into the engine's
output instructions. Moonotype supplies the underlying arithmetic, variables,
control flow and rendering. HarfBuzz shapes both font formats during tests.

The [MIT notice](Moonotype-LICENSE.txt) covers Moonotype. The generated
font uses JetBrains Mono outlines and is distributed under the SIL Open
Font License 1.1. The build includes that license as `OFL.txt`. Original
CrispBASIC code uses the repository's [BSD license](../../LICENSE).
