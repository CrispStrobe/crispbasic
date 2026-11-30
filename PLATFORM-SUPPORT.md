# Platform and architecture support

There is no single universal support level. CrispBASIC has an interpreter,
an independent compiler, SDL application bundles, and logical simulation
adapters. A target in one route does not automatically exist in the others.

The compiler catalog contains **34 canonical application targets** and covers
the application routes in the [pinned target reference](compiler-platforms/target-reference.json).
The full target names, formats, CPU requirements and language profiles are in
[COMPILATION-TARGETS.md](COMPILATION-TARGETS.md). This page records the host and
graphics distinctions that a target count alone cannot describe.

## Desktop and browser hosts

| Host / architecture | Independent compiled application | Native interpreter | Full SDL application | Restricted WASM interpreter |
| --- | --- | --- | --- | --- |
| Linux x86-64 | `native`, actual executable tests | Yes | Native pack and replay viewer | Node and browser |
| Linux ARM64 | `native`, actual ARM64 CI and CPU-emulation comparisons | Yes | Native pack and replay viewer | Node; browser uses the common restricted WASM artifact |
| Linux ARMv7 hard-float | `native` / `lxthumb2`, CPU-emulated execution | Yes, VFPv3-D16 | Native pack, requires NEON; CPU-emulated qualification | Common WASM artifact; no separate ARMv7 Node/browser qualification claim |
| macOS ARM64 | `native`, actual Mach-O compiler CI | No native host in this repository | Full SDL through the web pack | Actual macOS Node CLI CI |
| macOS x86-64 | No dedicated native compiler qualification job | No | Web pack; no native package | Common WASM artifact; host-specific execution not separately qualified |
| Windows x86-64 | `native`, MinGW GCC C99; real PE execution gate added in this increment | No | Full SDL through the web pack | Actual Windows Node CLI CI |
| Windows ARM64 | No qualified native compiler route | No | Web pack; no native package | Common artifact; no dedicated Windows ARM64 execution gate |
| Browser with required WASM features | Compiled WASI applications need a matching host | Not applicable | Full SDL WASM pack and offline replay | Worker runtime; Chromium execution gate |

Windows native compiled programs use binary C standard streams, preserving
VDU bytes and byte `0x1a` input. Staging uses `program.exe`; CLI output defaults
to `.exe` on Windows. The new gate checks actual PE machine identity, two
fresh executions per fixture, fixed expected bytes and an independent pinned
WASM interpreter. Read the
[current qualification record](validation/shared-graphics-platforms-20261130/README.md)
for that job's observed result; the presence of a job is not a passing result.

`native` uses the host C toolchain; it is not a cross-OS alias. Native SDL
packaging remains Linux-specific. A macOS or Windows user can produce the web
SDL artifact, but cannot select `linux-x64` and expect a native macOS/Windows
application. Android/iOS packaging, native desktop SDL ports and additional
browser-engine qualification remain separate work.

## Other compiled architectures

| Family | Canonical routes | Executed artifact / qualification boundary | Graphics |
| --- | --- | --- | --- |
| Linux cross targets | `lx386`, `lxthumb2`, `lxppc`, `lx68k` | Real static ELF builds and CPU/OS-call execution tests; selected libc defines the minimum ABI | Console/VDU output; replay on a supported SDL host |
| WASM | `wasm32-wasi`, `wasm32-brickwright` | Actual WASM command execution; the second adds the documented six GPIO/timing imports | Console/VDU output; no linked SDL renderer or live readback |
| RP2040 | `pico`, `rp2040-sram` | Flash UF2/ELF/BIN or SRAM image; firmware and machine-adapter tests are separate routes | UART/VDU output; no display driver implied |
| AVR | `arduino-uno`, `arduino-nano`, `arduino-mega`, `atmega168p` | Actual binary64-capable AVR toolchain and per-device memory limits; Uno has repeated machine-adapter execution | UART/VDU output; no SDL |
| SDK boards | `microbit-v2`, `esp8266`, `stm32`, `pybadge`, `esp32`, `esp32-c3`, `esp32-s3` | Complete pinned SDK builds and firmware packaging, with actual target/flash/RAM checks | Console and digital I/O; on-board displays and general peripherals are not automatically supported |
| Generic RV32 | `riscv32` | Real RV32IMAC/ILP32 binary and repeated console-machine execution | Console only; no input or GPIO in this generic contract |
| 8080 / Z80 | `cpm8080`, `cpmz80` | Compact C89, CP/M COM image and CPU execution | Compact console subset |
| 8086 / PDP-11 | `msdos`, `unixv7`, `bk10dx` | Compact C89; real DOS MZ, UNIX V7 or BK image and CPU/OS-call harnesses | Compact console subset; BK additionally requires its EIS ROM contract |
| 6502 / 65C02 | `bbct`, `bbctiny`, `bbct6502`, `eater6502` | Compact C89; MOS images or Eater ROM with reset vector | Compact console subset |
| 8051 / 6303 | `stc89c52rc`, `fuzix6303` | Compact C89; bounded flash/FUZIX images and machine execution harnesses | Compact console subset |
| 68000 | `ataritos`, `amigacpm` | Compact C89; genuine TOS relocation or CP/M-68K format, separate from Linux m68k | Compact console subset |

There are 14 canonical flash/ROM firmware routes in the catalog. They do not
all run the same language profile: STC89C52RC and Eater 6502 use the compact
integer compiler, while the other firmware routes use the documented C99
subset. Resource limits, toolchain requirements and supported pins remain
target-specific. Build and emulator evidence does not establish physical-board
flashing, electrical behavior or complete peripheral support.

The `lx386` name does not establish original 80386 compatibility: the qualified
Debian libc requires i686. Linux m68k uses a 68020/68881 ABI, while TOS and
CP/M-68K use 68000-only startup/arithmetic. These CPU/OS requirements are
deliberate parts of the catalog, not interchangeable architecture names.

## Graphics support is a separate contract

The [shared SDL replay API](GRAPHICS.md) makes captured output useful across
hosts without introducing a second VDU renderer. It accepts exact binary
output from a producer, including compiled C99 programs and restricted
interpreter sessions. It does not supply live keyboard/mouse interaction,
query responses, original timing or sound to that producer.

Full graphical source execution should use the full SDL interpreter/bundler.
Compiled programs currently have supported VDU emission and replay. Compact
targets continue to reject the broader graphics syntax rather than claiming
that desktop SDL runs on small machines. Brickwright's partial canvas preview
also remains a separate consumer.

## Work still needed for broader parity

- Native SDL packs and launchers for macOS and Windows, with platform library
  packaging, artifact validation and real desktop execution.
- A live compiled graphics-host interface for event input, timing, sound and
  synchronous queries such as `POINT`; VDU replay alone cannot provide these.
- Dedicated host execution gates for macOS x64, Windows ARM64 and further
  browser engines before claiming those combinations as qualified.
- Display/peripheral adapters for boards that have hardware beyond the
  documented digital-I/O/timing and console interfaces.
- Physical-board and desktop-device qualification where only build or
  emulator evidence currently exists.

Use `compile --list-targets --json` for the compiler inventory and ordinary
`--list-targets` for logical simulation profiles. They answer different
questions. The [portability guide](PORTABILITY.md) describes Circuit, CAD and
producer integrations; a logical profile does not itself compile firmware.
