# CrispBASIC Compact on the Commodore 64

`hal/c64/` builds Compact as an ordinary C64 program, `build/c64/cbasic.prg`,
that runs on top of any KERNAL implementing the documented jump table. The
reference machine is Brickwright's open ROM set: Pascual's BASIC and KERNAL
(MIT, [Pascuals-BASIC](https://github.com/Pascual-Candel-Palazon/Pascuals-BASIC)
commit `84f96d0`) and Brickwright's character ROM.

```sh
sh compact/hal/c64/build.sh                 # cc65 2.18+ on PATH (or /opt/homebrew/bin)
BW_CHIPS=/path/to/chips/dist/web C64_ROMS=/dir/with/kernal.bin,basic.bin,chargen.bin \
  npm run test:compact-c64                  # host + C64 build, 23 programs + C64 checks
BW_CHIPS=... C64_ROMS=... npm run bench:compact-c64
```

`C64_ROMS` may also point at Pascual's `bin/` (`kernal_c64.bin`, `basic_c64.bin`).

## Using it

`LOAD "CBASIC",8` (or drop the PRG on Brickwright's C64 / quickload it) and
`RUN`: the file starts with the one-line BASIC program `SYS 2061`, so Pascual's
BASIC starts Compact. Compact clears the screen, switches to the upper/lower
case character set and prints `CrispBASIC Compact` / `Ready`.

- Lines are entered with the KERNAL screen editor (CHRIN), so the usual C64
  editing works: move the cursor onto a `LIST`ed line, change it, press
  RETURN. A logical line is at most 80 characters (two screen rows).
- Keywords and variable names may be typed in either case (unshifted letters
  are lower case in this character set); `LIST` shows them in capitals.
  Strings keep their case.
- RUN/STOP stops a running program (`Break in <line>`). RESTORE does nothing.
- `PEEK(addr)` and `POKE addr,value` (addresses 0-65535, or -32768..-1) give
  access to the hardware, e.g. `POKE 53280,0` (border black), `POKE 53281,6`
  (background), `POKE 54296,15` (SID volume). The BASIC ROM area
  $A000-$BFFF reads as RAM while Compact runs.
- There is no command to return to Pascual's BASIC; reset the machine.

## Memory map

| range | use |
|---|---|
| $0002-$0032 | cc65 runtime and float-core zero page ($1C-$8F is free for it: BASIC's zero page is unused while Compact runs) |
| $0090-$00FF, $0200-$03FF | KERNAL (unchanged); $033C-$03BF is used only by the test harness (see below) |
| $0400-$07FF | screen |
| $0801-$6C72 | program (PRG 25,754 bytes): BASIC stub, start-up, code (24.9 KB), constants, data |
| $6C73-$CBFF | variables, value/FOR/GOSUB stacks and the **program arena: 21,778 bytes** for program text, arrays and strings (the CPC build has 9,216) |
| $CC00-$CFFF | cc65 C stack (1 KiB) |
| $D000-$DFFF | I/O; $E000-$FFFF KERNAL ROM |

cc65's start-up code banks the BASIC ROM out (`$01 = $36`) and would restore it
on exit, which is how the arena reaches $CBFF. `build.sh` links twice, the
second time with `ARENA_SIZE` set so that the arena fills the gap exactly.

## HAL

`hal_c64.c` with the jump-table wrappers in `kernal.s`:

| hook | implementation |
|---|---|
| `hal_putc` | CHROUT ($FFD2). ASCII to PETSCII for the upper/lower set: `a-z` to $41-$5A, `A-Z` to $C1-$DA, `\n` to RETURN, `\f` (CLS) to $93 |
| `hal_getc` | CHRIN ($FFCF), one screen-editor line at a time, mapped back to ASCII. For `INPUT` the cursor is put back (PLOT, $FFF0) where the typed text began, so the core's echo overwrites it instead of printing it twice |
| `hal_mark` | `nop` + `rts`; the harness sets its breakpoint there |
| `hal_time` (`HAL_HAS_TIME`) | RDTIM ($FFDE) jiffies x 5 (1/300 s) |
| `hal_break` (`HAL_HAS_BREAK`) | RUN/STOP read from the keyboard matrix (CIA 1). Not the KERNAL's STOP ($FFE1): Pascual's KERNAL jumps from there into BASIC's break handler, and that ROM is banked out |
| `hal_peek`, `hal_poke` (`HAL_HAS_PEEKPOKE`) | direct memory access |

The NMI vector is pointed at an `rti` (RESTORE would otherwise warm-start the
banked-out BASIC). Graphics and sound hooks (`HAL_HAS_GFX`, `HAL_HAS_SOUND`)
are not implemented: the core does not call them yet, and `POKE` reaches the
VIC-II and SID directly.

## Compiler: cc65

Compared on the unchanged core (11 modules):

| | SDCC 4.5 `-mmos6502` | cc65 2.19 `-O -Or` |
|---|---|---|
| compiles the core | no: internal error (SIGSEGV) in `gc`, `str_alloc` (strs.c) and `store_line` (token.c), with every flag combination tried | yes |
| code + constants of the 9 modules SDCC compiles | 17,828 B (default) / 28,757 B (`--stack-auto`) | 17,635 B |
| locals and parameters | static, in 224 bytes of zero page: not re-entrant, but the evaluator is recursive, and the KERNAL leaves only $02-$8F | C stack, re-entrant |
| C64 support | none (own start-up code needed) | `c64` target, start-up code, BASIC stub, `setjmp` |

SDCC's mos6502 port cannot build Compact today, and its default memory model
does not fit the evaluator, so speed could not be compared; cc65 it is (zlib
licence; the build uses only its compiler, assembler, linker and runtime
library). The core is compiled for target `none` so that string and character
literals stay ASCII.

Build choices, measured on BM1/BM3 (seconds):

| step | BM1 | BM3 | PRG |
|---|---:|---:|---:|
| cc65 `-O -Or`, all C | 7.70 | | 25,740 |
| + `src/m6502/fp_6502.s` (add/sub/mul/div/compare in assembly) | 3.05 | 40.4 | 24,057 |
| + static locals (`-Cl`) for the modules that are never re-entered | 2.79 | 39.4 | 24,067 |
| + `-Oirs` instead of `-O -Or` (+1.75 KB) | 2.64 | 37.2 | 25,822 |
| + static locals in `binop` (cc65 pragma) | 2.64 | 35.3 | 25,754 |
| + `f_copy` in assembly (`FP_ASM_COPY`; cc65's `memcpy` is slow for 5 bytes) | 2.64 | 30.6 | 25,752 |
| + FOR frames padded to 16 bytes (index by shift, not multiply) | 2.09 | 30.0 | 25,754 |

`fp_6502.s` is bit-identical to the C float core: `tests/run-c64.mjs`
compares about 120 lines of pseudo-random `+ - * /`, comparisons and
`SIN COS SQR EXP LOG ^` against the host build.

## Measurements

PAL C64 (985,248 Hz) on the floooh/chips core, Pascual's KERNAL, ticks between
the two `hal_mark()` calls around `RUN` (so including the KERNAL's 60 Hz
interrupt, about 12% of the CPU with this KERNAL, and VIC-II bad lines, as on a
real machine). Pascual's BASIC was timed on the same emulated machine with
`TI` (black box: the benchmark programs with `T=TI` / `PRINT TI-T` added);
CBM BASIC V2 and CPC figures are the published / `compact/README.md` ones.

| benchmark | Compact C64 (s) | Pascual's BASIC (s) | CBM BASIC V2, published (s) | Compact CPC flat (s) | C64 / Pascual | C64 / CPC |
|---|---:|---:|---:|---:|---:|---:|
| a FOR+arith (1000) | 11.14 | | | 3.61 | | 3.09 |
| b string concat (1000) | 18.24 | | | 5.93 | | 3.08 |
| c SIN+SQR (100) | 9.27 | | | 3.27 | | 2.83 |
| d GOSUB (1000) | 3.26 | | | 1.28 | | 2.55 |
| BM1 | 2.09 | 1.50 | 1.2 | 0.80 | 1.39 | 2.61 |
| BM2 | 10.85 | 10.18 | 9.3 | 3.75 | 1.07 | 2.89 |
| BM3 | 30.56 | 19.42 | 17.6 | 10.95 | 1.57 | 2.79 |
| BM4 | 30.39 | 21.35 | 19.5 | 10.76 | 1.42 | 2.82 |
| BM5 | 32.64 | 23.05 | 21.0 | 11.61 | 1.42 | 2.81 |
| BM6 | 49.77 | 34.62 | 29.5 | 17.54 | 1.44 | 2.84 |
| BM7 | 83.62 | 54.60 | 47.5 | 28.16 | 1.53 | 2.97 |
| BM8 | 12.17 | 12.22 | 119.3 | 4.00 | 1.00 | 3.04 |
| geo-mean BM1-7 | | | | | **1.40** | **2.82** |

The CPC runs a 4 MHz Z80 (effectively ~3.3 MHz with wait states) against the
C64's 0.985 MHz 6502, so 2.8x is about what the clock ratio predicts. The
published CBM BASIC V2 BM8 figure (119.3 s) does not match the 12.2 s Pascual's
BASIC needs for `bench/programs.mjs`'s BM8 (100 iterations); compare BM8 with
Pascual's column only.

## Limits

- Speed: 1.4x Pascual's BASIC's time on the Rugg/Feldman loops (geo-mean
  BM1-7, 1.07x-1.57x), level with it on BM8 (transcendentals). The next levers are the
  evaluator's C-stack glue (`expr`/`primary` are recursive, so cc65 keeps their
  locals on its slow software stack), `vars[i]`/`vstk[i]` indexing (5- and
  6-byte elements: a runtime multiply each), the linear line search of
  `GOTO`/`GOSUB`, and `f_div`.
- Size: 25.8 KB PRG, so the arena is 21.8 KB. Code under the I/O area or
  the KERNAL, or a cartridge build, would free more.
- Typing: lines are limited to 80 characters by the screen editor; there is
  no line-number `RUN n`, `AUTO`, `RENUM` (core dialect limits, see
  `compact/README.md`).
- The test harness types through the keyboard buffer ($0277/$C6) and reads
  the output from a 128-byte ring in the cassette buffer that the HAL fills
  only when the harness has written the magic byte $C6 to $033C. Programs may
  use the cassette buffer freely otherwise.
