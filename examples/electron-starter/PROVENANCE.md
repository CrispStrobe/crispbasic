# Authorship and references

This directory contains new BBC BASIC implementations of educational activities
described for the Acorn Electron Introductory Cassette. The new source,
instructions, procedural geometry and sound choices use the repository's
[BSD-3-Clause licence](https://github.com/CrispStrobe/crispbasic/blob/main/LICENSE). This is an independent project with its
own presentation, not an Acorn release or an authorised edition of the cassette.

## Process

The research stage read descriptive documentation, catalogues and a firsthand
review. It did not download or read cassette images, program binaries, original
BASIC listings, detokenised source, disassembly, sprite tables or music data.
Implementation contributors were started with only a behavioural brief and the
current CrispBASIC runtime interfaces. Each wrote its specification before its
implementation. The historical review, which also comments on implementation
details, was not supplied to implementation contributors.

The group specifications record the new design decisions. New mazes, terrain,
shapes, messages and sound choices must be authored here. Do not copy an original
screen composition or translate the original source. Maintain this separation
when adding missing activities or improving historical behaviour coverage.

This record describes the materials used in this development session. It does
not assert that an AI model's training corpus is known or that a process label
alone proves legal independence.

## Descriptive sources consulted by the research stage

1. Acorn Computers, *Electron User Guide*, chapter 4, printed pp. 9-14:
   <https://www.acornelectron.co.uk/ugs/electron/acorn_computers/ug-english/chapter004_eng.html>.
   Purpose and controls of fourteen named entries, including INTRO and MESSAGE.
2. Acorn Computers, *Electron* promotional brochure, four pages:
   <https://static1.squarespace.com/static/668031d72eeda76df26fd015/t/69f35d33c67d0f6d08a113a8/1777556788567/Acorn%2Belectron%2B-%2Bpromotional%2BMaterial.pdf>.
   Advertises nineteen programs; also describes the platform's memory/display.
3. Masoud Yazdani, "ELECTRON GOTO", letter in *Acorn User* (1983), indexed scan:
   <https://manuals.plus/m/0b30e44afdb44d3571ae7d5555b7f45ad436ec47da4c19d3ad839192f9e288c6>.
   Author's confirmation of the turtle, maze, greeter and river-puzzle activities.
4. Dave E, "Start Programming With The Electron", firsthand review, *EUG* 71:
   <https://acornelectron.co.uk/eug/revs/addison/Start_Programming_With_The_Electron_000.html>.
   Names and observed functions of GREETER, RIVERGAME, TURTLE and SOLVER.
5. Centre for Computing History, physical cassette CH7026:
   <https://www.computinghistory.org.uk/det/7026/Acorn-Eledtron-Introductory-Cassette/>.
   Catalogues the cassette as 1983; Acorn Electron World's catalogue instead
   labels it 1982. No claim is made here that 1982 is a verified copyright date.

## Scope and dependencies

Eighteen named entries are documented. The advertised nineteen-program count
is unresolved. Do not invent a nineteenth title or claim a verified complete
tape directory. Establish the missing entry or explain the count using a lawful
catalogue/inlay/black-box observation, without reading implementation material.

The suite includes no historical recordings, ROMs, extracted character sets,
binary assets or third-party BASIC code. All pictures are constructed by the
new BASIC drawing procedures. Text glyphs and sound synthesis are supplied by
the selected runtime; the suite's licence does not relicense that runtime or
its fonts. BBCSDL's existing notices remain applicable.

Original Electron execution, exact historical timings and pixel-identical
output are not established by modern SDL execution. Track each qualification
separately in the manifest and README.
