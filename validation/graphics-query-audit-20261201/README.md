# Verified graphics-query qualification

This evidence branch records a read-only audit of existing
[PR #32](https://github.com/CrispStrobe/crispbasic/pull/32); it is not another
implementation branch or a merge target. No graphics implementation was
rewritten during this review.

## Source identity and hosted result

PR head: `b8458b77f98d3f033d7e4c0129416323c2a45b36`.
Tree: `96fa4e0d3fb5484ad1090d15a77307044d12d187`.
The tested synthetic merge `c80ea7e9a376597f8c5683cd58ed85e93b0fdd78` has
that same tree.

[Full SDL run 46718354853](https://github.com/CrispStrobe/crispbasic/actions/runs/46718354853)
passed all seven jobs on its second attempt. Chromium, Firefox and WebKit
each passed all 14 interaction tests. Each engine qualified both
`wasm32-wasi` and `wasm32-brickwright`, with 44 host-query and 44 compiled-query
assertions per target. Every recorded source-input fingerprint matches the
PR head; all six query executions agree on the source and output hashes.

- Query source SHA-256:
  `80839e6642d47db032d4fc80aeb3bf67359caf412fabf8267e8244e345713dbb`
- Query output SHA-256:
  `d8f648f775f2b909c8a59a419b15c2460ed1e7af0e574fde865e989e59011a41`
- Original Actions artifact: `15539137800`, 2,673,927 bytes.
- Original artifact SHA-256:
  `4861e0e227680e916e5c0f5c30264281cfe0c3d360b4ee6a657060e210f62c05`.

The original ZIP's size, GitHub-advertised SHA-256 and internal CRC were
verified. `qualification-receipts.tar.gz` preserves all 67 JSON receipts from
that ZIP, the full audit report and the temporary-integration test logs.
Screenshots and runtime binaries from the original ZIP are not duplicated
here. `SHA256SUMS` verifies this archive and the separately readable audit
report; an internal manifest verifies every archived member.

The same head also passed
[ARM CPU emulation](https://github.com/CrispStrobe/crispbasic/actions/runs/46718354618)
and [Windows WASM qualification](https://github.com/CrispStrobe/crispbasic/actions/runs/46718354272).
These are separate checks, not inferred from browser output.

## Integration boundary

A temporary, conflict-free combination with main
`ae996ea436a5882d36578718f61e5b86c68e9c1c` produced tree
`f53a349f76d6dc138d2de41be5fee0ffb7336032` and passed 380 source/package
tests plus 28 workflow contracts, with zero failures or skips. This temporary
merge was discarded after the audit; PR #32 retains its existing head.

The successful hosted runs identify their historical base `3eafeb8e`, not
the later main. The general workflow's WASM job remained queued when this
record was captured, with its dependent jobs still required. This record
does not declare the PR ready to merge, replace qualification against a newer
integration base, or claim a native compiled SDL pipe/mailbox host.
