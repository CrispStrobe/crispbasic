# Seven SDK firmware builds at the continuation revision

All seven SDK board jobs passed in [run 46368119226](https://github.com/CrispStrobe/crispbasic/actions/runs/46368119226).
This closes the missing SDK rerun for compiler implementation
[`4fce04bf55990ac15da949f78adba841b0375fc4`](https://github.com/CrispStrobe/crispbasic/commit/4fce04bf55990ac15da949f78adba841b0375fc4).
The other two workflow jobs, WASM and Linux, were intentionally skipped by the
SDK-only selector. They are not included as new execution evidence here.

The job logs identify GitHub's synthetic PR checkout
`fa4d1e5a26273bf06a5ff7fd3da42e93e2018dc7`. Fresh GitHub commit metadata in
[head-merge-equivalence.json](head-merge-equivalence.json) establishes that its
tree and the implementation tree are both
`e11ea5c4b6b8d9c2b15564aa3b937e4ab602f32d`.

## What was built

Each job installed PlatformIO 6.1.18 and compiled the unchanged public
`examples/compiler/targets/numeric.bas` fixture through the real pinned board
SDK, C/C++ compiler and linker. The fixture contains console input, array
indexing, functions, strings, and dynamically evaluated binary64 maths.
It is BASIC compiled to independent C99 and firmware, with no BASIC interpreter
embedded in the output. The fixture does not contain a paired continuation;
this run qualifies its build at the continuation implementation revision.

| Target | Board | Flash bytes | Static RAM bytes | Produced flash image |
| --- | --- | ---: | ---: | --- |
| `microbit-v2` | BBC micro:bit v2 / nRF52833 | 39,772 | 640 | Intel HEX |
| `esp8266` | NodeMCU ESP-12E, 4 MiB | 299,207 | 30,016 | BIN at `0x0` |
| `stm32` | Blue Pill STM32F103C8, 64 KiB | 60,864 | 3,648 | BIN at `0x08000000` |
| `pybadge` | Adafruit PyBadge M4 / SAMD51J19A | 48,544 | 3,052 | BIN at `0x4000` |
| `esp32` | ESP32 Dev Module / WROOM-32 | 299,289 | 21,852 | Four-image flash package |
| `esp32-c3` | ESP32-C3-DevKitM-1 | 306,752 | 61,660 | Four-image flash package |
| `esp32-s3` | ESP32-S3-DevKitC-1-N8, no PSRAM | 295,521 | 57,064 | Four-image flash package |

Each target also has a generated C file, ELF, rebuildable project ZIP,
firmware ZIP, board JSON and build receipt: **42 preserved artifact members**.
The ESP32-family firmware bundles each include `bootloader.bin`,
`partitions.bin`, `boot_app0.bin` and `firmware.bin`, their actual offsets,
and the corresponding esptool arguments. The exact images, lengths and hashes
are in [qualification.json](qualification.json).

The STM32 fixture uses 60,864 of its 65,536 application-flash bytes. This
leaves 4,672 bytes under the link gate; larger programs may exceed that limit.
The listed RAM values are static allocations, not measurements of dynamic
stack/heap use. Every SDK profile reserves an additional 4,096 bytes in its
static-RAM gate.

## Verification and preserved evidence

The [verification script](verify_sdk_artifacts.py) completed successfully. It
checks the exact compiler pin and verifier inputs, successful run metadata,
the common checkout tree, all seven Actions ZIP lengths and SHA-256 hashes,
every build-receipt artifact length and SHA-256 hash, the actual ELF CPU and
resource accounting, and each packaged flash image's bytes and hash. It also
checks nonoverlapping flash ranges, exactly one application image, and all
four required boot/application images for the ESP32 family.

The downloaded Actions ZIPs contain 22,729,818 bytes of extracted artifacts.
The archive manifest records a digest for every retained member. The original
GitHub artifact IDs and archive hashes are retained in
[artifacts.json](artifacts.json). All seven raw job logs, complete run metadata,
and per-board receipts are preserved with the generated outputs.

This is **real firmware compile/link and package verification**. These seven
new SDK builds were not booted in an emulator or flashed onto physical boards.
Their receipt status remains `build-only`; the additional local verification
is reported as `build-and-package-verified`. Uno/Pico simulator evidence and
the thirteen compact CPU tests are separate qualifications.

The result applies to the exact implementation above. A later compiler change
needs its own qualification, or an explicit byte-identity proof for the
relevant generated C and target build inputs.
