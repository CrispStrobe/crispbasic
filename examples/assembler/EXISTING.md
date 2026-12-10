# Inline assembly on existing interpreters

These lessons target the assembler built into each interpreter. Use trusted
source and match the program to the CPU before running it. The Linux examples
execute on the selected native processor. The standard restricted WASM
interpreter refuses assembly, CALL and USR. See the
[assembler roadmap](../../docs/assembler-roadmap.md) for the separate guest
6502 profile.

Every example resets `P%` to the same buffer on both passes. `OPT 0` allows
the assembler to discover label addresses, then `OPT 2` checks the result.
Make the suggested edit and run the program again. The BASIC variable changes
the machine code emitted by the assembler.

| Source | What to inspect | Initial result | Edited result |
| --- | --- | --- | --- |
| [Linux x86-64](native/linux-x64.bas) | ECX counts iterations. EAX accumulates sevens and returns the result through USR. | 42 | Change n% from 6 to 9 for 63. |
| [Linux AArch64](native/linux-arm64.bas) | W1 counts down. W0 holds the result. SUBS sets the flags for B.NE. | 42 | Change n% from 6 to 9 for 63. |
| [Linux ARMv7](native/linux-armv7.bas) | R1 counts down. R0 returns the result and BX LR returns control. | 42 | Change n% from 6 to 9 for 63. |
| [Z80 multiply](z80/multiply.bas) | EXX moves the low word to alternate HL, then LD HL,0 clears the high word. | 42 | Change n% from 6 to 9 for 63. |
| [Z80 table](z80/table.bas) | CALL writes eight bytes to a separate DIM block. BASIC prints them one per line. | 6, 12, 18, 24, 30, 36, 42, 48 | Change n% from 6 to 9 for 9, 18, 27, 36, 45, 54, 63, 72. |
| [PicoBB Thumb](pico/thumb.bas) | A forward branch skips MOVS. A% and B% supply R0 and R1. USR returns R0 and CALL stores R1 at the address in R0. | 42, 72, 12345678 (hex) | Change n% from 2 to 5 for 45, 75, 12345678 (hex). |

Use a positive count for the multiply loops. They subtract one before
testing for zero. The Pico example uses the aligned `entry` and `write`
labels for its calls. It requires the console firmware. The logical pin
simulation in a browser has a different host contract.

## Run the checks

The portable source test checks listing preparation and exact diagnostic
boundaries in all four ordinary compiler census profiles.

```sh
node --test tests/assembler-existing.test.mjs
```

On a matching Linux host with the [native toolchain](../../native/README.md),
build the interpreter, then run the two variants. For the ARM Linux runners use
the same target, executable and runner settings as the
[CPU emulation suite](../../CPU-EMULATION.md). Apple Silicon SDL uses its
own allocation and instruction cache handling in the
[SDL bundle tests](../../tests/bundle-sdl.test.mjs).

```sh
npm run build:native
node --test tests/assembler-existing-native.test.mjs
```

The Z80 suite loads each numbered listing into three fresh machines. The
BBCZ80 runner supplies a console shim. Full CP/M boots from the system image
and runs BBCBASIC.COM from a RAM disk. The CPC harness uses both rebuilt
[CrispBASIC CPC ROMs](../../rom/cpc/README.md) with Open CPC firmware.
Set the paths below to the respective checkouts. The [firmware checkout](https://github.com/CrispStrobe/open-cpc-firmware)
supplies the font for the CPC test harness.

```sh
export BRICKWRIGHT=/path/to/brickwright
export BW_BOARD=/path/to/bw-board
static="$BRICKWRIGHT/overlay/scratch-gui/static"
export BBCZ80_COM="$static/roms/bbcbasic.com"
export BW_CHIPS="$static/chips"
export CPC_FIRMWARE="$static/cpc-open/cpc-firmware.rom"
export CPC_FONT=/path/to/open-cpc-firmware/font/charset.bin
sh rom/cpc/build.sh
node --test tests/assembler-existing-z80.test.mjs
```

To run the PicoBB check, prepare Brickwright with its board dependencies,
set `BRICKWRIGHT` as above, and use the [pinned firmware with LittleFS](../../docs/picobb.md).
The test verifies the UF2 digest before booting it, checks that the typed
commands match CrispBASIC's listing adapter, and compares all three UART
output lines for both values of n%.

```sh
export PICOBB_UF2="$PWD/.build/picobb/bbcbasic_console_pico_filesystem.uf2"
node --test tests/assembler-existing-pico.test.mjs
```

## Evidence

The two Z80 examples passed with both operands on the BBCZ80 runner
and a cold boot of CP/M 2.2 using [bw-board 6cda632](https://github.com/CrispStrobe/bw-board/tree/6cda6322fcdc2aee6be9e92efcb8ac74a9b23544)
and [Brickwright 2cafeea](https://github.com/CrispStrobe/brickwright/tree/2cafeeaf57d398c1d2829b29e7c8d924c6951e47).
These eight checks ran in V8 with the source modules and ROM bytes loaded
directly. The new CPC ROM pair built successfully. Native, CPC and PicoBB
execution of these exact files still require separate verification.
