# PR #66 hosted qualification snapshot

Observed: 2026-12-02 22:55:40 UTC.

Candidate: `7a369686e543efa925f0a9147a6b313cd18fe38e`. Base: `c4a9d6aed5454428c9f341a3911ded52628bae3c`. Executed test-merge expected: `1bdfaff60b9a7df23c5c8c0aea7734e57fa0d2ec`, tree `3ae95815a12b6f384e51431b992cd7fefa95ec54`.

The policy selects 26 jobs. 1 succeeded, 1 are running, 15 are queued, and 9 await creation. 0 selected jobs have a nonsuccess conclusion. 1 successful selected checkouts are independently verified.

Complete qualification established: **no**.

The PR remains held. This read-only review does not retry, remove holds, merge, or modify remote state. Unselected/skipped placeholders are not counted toward the gate. Synthetic merge metadata independently verifies ordered base/candidate parents and the expected source tree.

| Selected job | ID | Run ID | Status | Conclusion |
| --- | ---: | ---: | --- | --- |
| source | 143850003579 | 46988856003 | queued |  |
| imported-history | 143850004019 | 46988856003 | queued |  |
| board-targets | 143850004066 | 46988856003 | queued |  |
| wasm | 143850004095 | 46988856003 | queued |  |
| Native arm64 | 143850004112 | 46988856003 | queued |  |
| Native x64 | 143850004270 | 46988856003 | queued |  |
| linux-armv7 on cortex-a7 | 143849984894 | 46988855923 | queued |  |
| linux-arm64 on cortex-a53 | 143849985459 | 46988855923 | queued |  |
| Full SDL linux-arm64 | 143849985029 | 46988855875 | completed | success |
| Full SDL linux-x64 | 143849985450 | 46988855875 | queued |  |
| Full native SDL windows-x64 | 143849985457 | 46988855875 | queued |  |
| Full SDL single offline HTML page | 143849985482 | 46988855875 | queued |  |
| Full native SDL macos-x64 | 143849985499 | 46988855875 | queued |  |
| Full native SDL windows-arm64 | 143849985575 | 46988855875 | queued |  |
| Full SDL ARMv7 CPU execution | 143849985610 | 46988855875 | queued |  |
| Full native SDL macos-arm64 | 143849985619 | 46988855875 | queued |  |
| Windows x64 builds and executes WebAssembly | 143849985275 | 46988855909 | in_progress |  |

See summary.json for all missing jobs, unselected placeholders and checkout verification results. The snapshot JSON files retain original job/step metadata. Checkout log excerpts are inert text; the repository parser validates each initial pinned checkout and each excerpt has a SHA-256 digest.
