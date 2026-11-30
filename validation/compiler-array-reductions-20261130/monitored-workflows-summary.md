# Monitored public qualification workflows

All four assigned workflows completed successfully. Evidence directories are finalized. All test counts overlap and should be read by suite, not added as unique tests.

| Workflow | Run | Executed successful jobs | Intentional skipped jobs | Evidence |
| --- | ---: | ---: | ---: | --- |
| source | [46381271524](https://github.com/CrispStrobe/crispbasic/actions/runs/46381271524) | 3 | 5 | `source/` |
| general | [46381407571](https://github.com/CrispStrobe/crispbasic/actions/runs/46381407571) | 10 | 2 | `general/` |
| cpu | [46381407465](https://github.com/CrispStrobe/crispbasic/actions/runs/46381407465) | 2 | 0 | `cpu/` |
| sdl | [46381407494](https://github.com/CrispStrobe/crispbasic/actions/runs/46381407494) | 4 | 0 | `sdl/` |

Saved implementation head `6fe615c0269d7f1c3ed19d56efa94bbcadbf678f`, tree `4799ccae90adb664b348df63a1429c262b3ae999`. Source push tested the saved head. All executed PR jobs checked out `0b4d2d67794135da4ecf978263c5157b18474416`; that synthetic merge has the identical implementation tree. See `tree-equivalence.json` and per-family `job-log-summary.json`. These identities describe the completed runs without making a claim about the PR's current state.

## Recorded results

- Source push: 230 source/package tests, 11 release-workflow contracts and 230 vendor-export tests; no failures or test skips.
- Native x64 and ARM64: each 87 runtime, 443 differential, and compiler core 185 passed/34 optional-tool skips (219 total). Source/contracts/vendor checks also passed on both.
- WASM: 204 runtime, 399 compiled-C differential, 11 parity, 14 external corpus; real browser worker 18 and offline bundle 12.
- Portable CLI: macOS 15, Linux ARM64 15, Windows 14.
- Public MCU firmware: each of Uno and Pico has eight named fixtures and 16 cold boots. All 40 firmware files and 16 generated C files verified against their receipts.
- ARM CPU: each ARMv7 and ARM64 has 87 runtime, 443 compiler differential, 399 actual guest ELF builds, zero skips.
- Full SDL: Linux x64/ARM64 each 12 execution and 10 packaging; ARMv7 12 execution; web 15 packaging and 13 real browser tests.

## Download integrity

All 12 GitHub artifacts passed advertised SHA-256 and byte length, ZIP CRC and safe extraction path verification. Per-family `artifact-manifest.json` files contain exact SHA-256 values, paths and receipt links. `receipt-integrity.json` files separately match generated outputs to their build/simulator receipts. Complete ZIPs, extracted firmware/executables, metadata and logs are retained.

Detailed family READMEs and `summary.json` are the review entry points. This monitoring task made no GitHub mutations.
