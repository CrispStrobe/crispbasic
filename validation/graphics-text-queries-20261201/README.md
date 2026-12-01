# Graphics text-query host checkpoint — 1 December 2026

Implementation starts from `main` at
`f4307b7a44b7e0ec54f5dd2de6c245ded030c56c`. The first remote implementation
checkpoint is `d8a32a9c8ccad6b95b112a6ceb03680d555941eb`, with verified Git tree
`c792eee813d7c0cebe41726fed2df50697b0c4b4`, in
[PR #32](https://github.com/CrispStrobe/crispbasic/pull/32).

## Implemented boundary

The five-i32 graphics import remains ABI version 1. Operation revision 2 adds
POS, VPOS, packed screen-character GET and byte-preserving WIDTH. Direct and
worker hosts validate guest memory and snapshot payloads; the SDL dispatcher
uses the original cursor, character and width services after preceding VDU
commands. WIDTH is limited to 65,536 raw bytes, with pending text charged to
the bounded output queue. Old or unknown SDL operation revisions fail before
mailbox access, leaving earlier byte-only work usable.

No compiler source, package.json, PLAN.md or COMPILER.md is changed. The new
BBC source emit hook remains coordinated with the active compiler work. The
new host operations are available to custom producers; this checkpoint does
not claim compiled BBC-language acceptance of the new syntax.

## Executed local checks

| Check | Result |
| --- | --- |
| Focused host/worker/SDL stream and production C cancellation tests | 37 passed; zero skips |
| `npm test` | 369 passed; zero skips |
| `npm run test:compiler` | 263 passed; 36 unavailable-toolchain skips; zero failures |
| Complete full SDL web-host rebuild | Succeeded with pinned Emscripten 3.1.64 (`a1fe3902bf73a3802eae0357d273d0e37ea79898`) |
| Actual browser launch | Blocked before any test by local socket restriction; no browser success claimed |

The local rebuilt runtime retains verified `build.json` inputs and SHA-256
digests. The JavaScript module digest is
`72735dbbee7ba601a842b1eaa5bf73509cee2f5b1d31416dd1b02877a572de3b`; the WASM
digest is `d01994322960d902867e3fb27b01c913cc2d4eef936a179936610dd849b3a5b1`.
Its source commit is the existing locked BBCSDL
`6c302988ee2a08c5f9a65fa3eb8e76bcacc6079f`. These identify a build, not a
completed browser execution. No interpreter source or toolchain lock changed.

## Browser qualification required

The existing three-engine SDL workflow runs
`scripts/test-sdl-interaction-browser.mjs`. Each WASM target's readback case
now records 44 additional host text queries across five independent groups:
cursor and TAB ordering; text-window coordinates; Latin-1 character bytes;
packed UTF-8 and GET$ byte lengths; width/control-byte filtering, empty and
65,536-byte strings; and changed screen/font-cell metrics. Query values are
compared with separately run full SDL BASIC and fixed expected anchors.
The receipt identifies these as host-only checks, without compiler emitters.

The local Chromium executable could report its version, but startup failed
with `socket() failed: Operation not permitted`. Its failed receipt contains
zero executed tests. The hosted Chromium, Firefox and WebKit jobs are the
required execution gate. Their actual results must be recorded before this
checkpoint is described as browser-qualified.

## Continuation: actual browser transport — 1 December 2026

The host branch remains based on `main` at `f4307b7a`; compiler PR #30 is
still draft. This continuation does not change `src/compiler/`, `package.json`,
`PLAN.md`, `COMPILER.md`, the SDL C host or its build input hashes.
Implementation checkpoint
[`7f07a296454058f2e25fb4d80da45a516951a6f2`](https://github.com/CrispStrobe/crispbasic/commit/7f07a296454058f2e25fb4d80da45a516951a6f2)
adds an independent real-browser ABI gate and three-engine CI invocation.
The retained receipt identifies the final harness bytes, including its
subsequent cleanup-accounting repair and three-second deadline probe.

| Executed check | Result and retained evidence |
| --- | --- |
| Actual Firefox 153 page and worker ABI suite | **6 passed; 0 skipped**, with unchanged source inputs and no cleanup failures. [Receipt](firefox-transport.json), [log](firefox-transport.log). |
| Direct and worker host, SDL stream and production C cancellation suite | **50 passed; 0 skipped**. [Log](host-focused.log). |
| Deliberately rejected browser-context cleanup | Process exits 1; all six records report `failed`; receipt reports `passed: false`. [Probe and hashes](cleanup-rejection.json). |
| Actual Firefox full SDL reference startup | Fails at native SDL renderer creation (`exit 7`), before text queries. [Failed receipt](firefox-sdl-startup-failed.json), [log](firefox-sdl-startup-failed.log). This is an environment failure, not a passed graphics comparison. |

The browser ABI suite uses hand-encoded guest modules and custom providers.
It executes operations 1–16 on both page and worker routes, preserves signed
32-bit results and preceding output, and sends empty, NUL/high-byte and
65,536-byte WIDTH payloads twice. Mutating a provider's received bytes cannot
change the next guest request. Invalid guest pointers/counts cannot invoke a
provider, request budgets fail at the exact boundary, and cancellation ignores
both late resolutions and late rejections while allowing a fresh run. Provider
errors and real worker deadlines release their workers. Direct providers work
on ordinary pages; asynchronous graphics workers diagnose missing isolation.

The harness now includes browser-context, browser and server cleanup outcomes
in its pass decision. The negative cleanup probe uses real Firefox and closes
each context normally before deliberately rejecting that cleanup promise. It
proves that successful request assertions cannot leave a green receipt after
cleanup fails.

The earlier local socket restriction no longer prevents Firefox page/worker
execution. Its installed headless renderer still cannot create WebGL, including
with the normal software-rendering preferences. No display server is installed.
The installed WebKit lacks required system libraries. The Chromium dependency
installer is unavailable through the permitted download route. These facts do
not relax the existing three-engine SDL differential gate. Hosted runs remain
necessary for actual rendering, text-query semantics, input/audio and pixel
comparison. The full SDL harness now retains initialization exit codes and
bounded runtime messages so an environment failure is diagnosable.

Reproduce the successful transport check with the installed Playwright and
Firefox versions:

```sh
CRISPBASIC_BROWSER=firefox node scripts/test-graphics-protocol-browser.mjs
node --test tests/compiled-graphics.test.mjs tests/compiled-wasm-session.test.mjs tests/sdl-stream.test.mjs tests/sdl-graphics-cancellation.test.mjs
```

The CI job runs the same transport script for Chromium, Firefox and WebKit.
This evidence establishes browser transport behavior only. The coordinated
BBC compiler emitter and the full SDL browser comparisons remain separate gates.
