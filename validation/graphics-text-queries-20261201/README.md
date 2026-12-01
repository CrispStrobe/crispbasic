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
