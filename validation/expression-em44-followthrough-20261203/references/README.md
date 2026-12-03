# Local reference preparation — December 3, 2026

## BBCSDL interpreter references

The requested prior native and WASM artifacts were reused from `/workspace/scratch/feec7adc560f/crispbasic/.build`, fingerprinted, and copied into `/workspace/scratch/5c4d9f5f7de0/crispbasic/.build` with the original build manifests and licenses. No prior checkout/build was changed.

`bbcsdl-reuse-provenance.json` records 14 matching local build-input files, ten WASM local-source hashes, six upstream-source hashes, all 41 standard BASIC library hashes, and the native/module/WASM artifact hashes. Both sessions execute `PRINT 6*7` with identical exact output and exit 0 (`bbcsdl-smoke.json`). These are reused artifacts, not fresh local interpreter builds. Native's original manifest records upstream/compiler/binary identity but does not embed hashes for each local source input; the current source checkout and candidate inputs were compared independently.

## Fresh ACK EM44 toolchain

The unmodified CrispBASIC `scripts/install-ack-em.sh` successfully built exact ACK commit `13eee468bcae3f8374efb3413ed8f4cd4b340a1b` into `ack-em/`. The only tracked ACK-source modification is the installer's specified `PLATS = em44 linux386` Makefile setting. The final source status, that diff, 167 installed-file hashes, installer hash and allowlisted dependency/build settings are in `ack-em-build-provenance.json`.

Existing extracted host build prerequisites were read without modification. Initial failed setup attempts are preserved: absent ninja, missing libconfig discovery, ACK's optional bwrap rule wrapper failing to resolve the absolute OBJ sandbox path, and bison's compiled-in m4 path. The successful attempt adds the prerequisite paths and `M4`, uses ACK's `AB_SANDBOX=no` setting and bounds Ninja at four workers. No compiler source, flags implementing language semantics, test assertion, lockfile or target runtime was patched to obtain success.

For live tests use:

```sh
ACK_EM_ROOT=/workspace/scratch/5c4d9f5f7de0/reference-review/ack-em
ACK_EM=/workspace/scratch/5c4d9f5f7de0/reference-review/ack-em/bin/ack
QEMU_I386=/workspace/scratch/5c4d9f5f7de0/reference-review/bin/qemu-i386
LD_LIBRARY_PATH=/workspace/scratch/5c4d9f5f7de0/reference-review/ack-em/host-libs
CRISPBASIC_REQUIRE_COMPACT_CROSS=1
```

The qemu-i386 executable is a copied static QEMU 10.0.13 binary. ACK's libconfig shared library was copied into `ack-em/host-libs` so test execution does not rely on another checkout's dependency directory. Build dependencies retain their original provenance scope; this work does not independently rebuild those host tools.

The original PR #73 test/catalog bytes remain unchanged in the first execution receipt. Root separately corrected only the installer usage-message script name during reference preparation; the build settings and pinned source are unchanged. `em44-original-live.log` and `.json` record **9 passed, zero failed, zero skipped**, including six original BASIC fixtures whose exact output and status match across host compact C, exported EM linked/run through `em_int`, and the same exported EM linked to Linux386 and run under qemu-i386. This is a local compact pilot qualification, not full hosted platform qualification, rich BASIC EM support, or native 64-bit support.
