# Compiled C99 board targets

The independent BASIC compiler can emit a single C translation unit for
native GCC, Raspberry Pi Pico, or Arduino Uno. Board compilation uses the
real SDK/compiler; it never substitutes the host interpreter for firmware.
`src/compiler-targets.mjs` returns explicit artifact hashes and a
`validation.status: "build-only"` receipt. A successful link alone does not
change that status to an execution pass.

```sh
crispbasic compile examples/compiler/pins.bas --target native -o pins
crispbasic compile examples/compiler/pins.bas --target arduino-uno -o pins.hex
crispbasic compile examples/compiler/pins.bas --target pico \
  --pico-sdk /path/to/pico-sdk -o pins.uf2
```

The CLI writes the generated C alongside the output. Uno produces Intel HEX
plus ELF; Pico produces UF2 plus ELF and BIN. `--emit-c` can be used when the
toolchain is installed elsewhere. Generated program logic is C99. Pico SDK
2.x headers require a C11 compilation mode, so its CMake project selects C11
without changing the emitted language subset.

## Platform contracts

| Target | Compiler | Pin identifiers | Console and clock |
| --- | --- | --- | --- |
| `native` | GCC, C99 | Logical IDs 0–255 | stdin/stdout; portable delays advance integer logical milliseconds; `TIME` uses the host elapsed clock independently |
| `arduino-uno` | AVR GCC with binary64 support, avr-libc | D0–D13 as 0–13; A0–A5 as 14–19 | UART0, 9600 baud, 16 MHz crystal; Timer0 CTC provides 1 ms ticks |
| `pico` | Pico SDK and arm-none-eabi-gcc | GP0–GP22 and GP25–GP28 | SDK UART0 console and monotonic SDK time |

Portable calls are `PROCpinMode`, `PROCdigitalWrite`, `PROCdigitalToggle`,
`FNdigitalRead`, `PROCdelay`, and `FNmillis`. Modes are `"input"`, `"output"`,
and `"input-pullup"`. A mode change retains the output latch; toggle inverts
that latch. Physical reads observe the GPIO input. Native reads use the
deterministic logical model: output reads return its latch, input-pullup
returns high, and an undriven plain input fails instead of inventing a level.

The firmware console occupies the usual UART pins: Uno D0/D1 and Pico
GP0/GP1. Assigning those pins to another purpose conflicts with that console.
Timer0 is reserved by the Uno adapter. Analog input, PWM and interrupts are
outside this portable pin library.

Native runs can write a JSON Lines trace by setting
`CRISPBASIC_TRACE=/path/to/trace.jsonl`. The trace records pin modes, writes,
reads, toggles and logical delays in the existing simulation host's format.

### Uno numeric and memory requirements

Uno builds require `-mdouble=64 -mlong-double=64`, including matching
avr-libc multilib support. Older AVR GCC installations that cannot provide
these options fail with a toolchain diagnostic. Falling back silently to
32-bit floating point would change program results. The checked build used
AVR GCC 14.2.0 and avr-libc 2.2.1.

The link gate limits application flash to 32,256 bytes and static SRAM to
1,536 bytes, reserving 512 bytes for stack/working storage. This is a static
capacity gate, not a bound on every possible allocation or recursive call.
The Uno has limited RAM; the compiler/runtime's documented target numeric
profile and diagnostic restrictions still apply. Board execution evidence
below covers the named pin fixture, not all language features on an Uno.

## Repeatable MCU trace verification

Build the BBCSDL WASM oracle, install the real toolchains, and prepare
Brickwright's pinned MCU package:

```sh
npm run build:wasm
git clone https://github.com/CrispStrobe/bw-board.git .build/bw-board
git -C .build/bw-board checkout cda715c16d4b733ceb73f7720a236b5ea9e3f21d
npm --prefix .build/bw-board ci --ignore-scripts --no-audit --no-fund

node scripts/verify-compiler-boards.mjs \
  --target uno --board-root .build/bw-board

node scripts/verify-compiler-boards.mjs \
  --target pico --board-root .build/bw-board \
  --pico-sdk /path/to/pico-sdk
```

`--cc`, `--objcopy`, `--size`, and `--cmake` select explicit tool executables.
`--build-directory` preserves a CMake build directory for incremental Pico
builds. `--output-directory` changes the default
`.build/compiler-board-proof` destination.

The verifier executes `examples/compiler/pins.bas` through the independently
implemented BBCSDL interpreter with its normal portable library. It then
compiles the same source, builds actual MCU images, and cold-boots each image
twice in Brickwright's corresponding AVR or RP2040 adapter. Pico runs its SDK
flash image and boot2; the verifier does not patch CPU registers to skip SDK
startup. It checks output edge count and levels exactly, UART bytes exactly,
and the requested 10 ms and 5 ms intervals to within 1 ms. The tolerance
accounts for the Uno's millisecond tick and instructions surrounding the
calls; an instantaneous host operation and executed MCU instructions do not
have identical timestamps.

Each run writes C, firmware and a JSON evidence report. The report records
the BASIC/C/firmware digests, compiler commands, reference trace, adapter
source digests, observed edges, timing error, and two cold boots. Missing
simulator dependencies yield an explicit `build-only` report with the
reason. A trace mismatch is a failing verification, not a build-only pass.

### Observed qualification, 2026-11-28

Both targets passed two cold boots against the same real BBCSDL source trace.
The MCU dependency was Brickwright `bw-board`
`cda715c16d4b733ceb73f7720a236b5ea9e3f21d`, with its locked AVR fork
`feea84c43e36e578841b5fce640202823b69b7f7` and RP2040 dependency. Pico used
Pico SDK 2.2.0 with the actual ARM GNU toolchain.

| Target | Requested intervals | Observed intervals | Result |
| --- | --- | --- | --- |
| Uno/ATmega328P, 16 MHz | 10 ms, 5 ms | 10.477437 ms, 4.816625 ms | Exact high/low/high transitions; both intervals inside 1 ms tolerance; two cold boots passed |
| Pico/RP2040, 125 MHz | 10 ms, 5 ms | 10.014960 ms, 5.010968 ms | Exact high/low/high transitions; both intervals inside 1 ms tolerance; two cold boots passed |

The measured Uno image used 7,240 flash bytes and 396 static SRAM bytes.
The Pico UF2 container was 69,632 bytes. These figures describe that generated
fixture at the recorded checkpoint; later runtime changes can change sizes
and instruction overhead and must rerun the verifier.

This proves a real firmware GPIO path through the pinned MCU simulators.
The trace sink records the simulator's GPIO boundary; it is not an electrical
circuit solver. The fixture exercises mode, write, delay and toggle; it emits
no console bytes and does not qualify UART input or floating-point output.
No physical board was flashed or measured.

## Brickwright integration boundary

The companion Brickwright change adds a **Compile BASIC** action and explicit
**BBC BASIC (compiled C99)** board profiles. It loads this repository's
compiler as a browser module, preserves the authored BASIC, and exposes the
C result through the existing C view. Uno C builds reuse the existing
compiler, firmware/emulation and flash routes with the binary64 flags.

The hosted RP2040 C service currently builds an SRAM-only image without the
Pico SDK. The GUI therefore refuses to send SDK-generated C to that route.
Build the UF2 with this CLI and load it through the existing firmware route.
An older hosted AVR compiler may also refuse the required binary64 flags;
that is reported, not silently downgraded. Local CLI builds and the simulator
proof above are independent of that hosted service's deployment.

This compiled route is separate from the Pico interpreter-firmware route.
It neither changes that firmware nor replaces its console/upload behavior.
