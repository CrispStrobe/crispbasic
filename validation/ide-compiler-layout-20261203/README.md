# Independent IDE compiler continuation — 3 December 2026

## Intake and baseline

Base: `7d4e5a5e2db456eb9a9e294c439541b0afc4c173`, tree
`8cd671dbfaceea604693a071b2de7c431dd8702b` (the actual #79 merge).
GitHub returned zero open PRs and 164 branch heads. Local ancestry analysis
classified 128 heads as ancestors of main, and 36 outside main: 34 evidence,
qualification or validation heads plus historical
`diagnostic/crisp-win-record` at `f1a0ca7411bdfe7e2e6e1a3a6fb0835a94c66668`
and superseded `fix/matrix-dot-dest-shapes-20261202` at
`7f17d77ed3ca408f5659eaaa794edfdb292cbe47`. Existing structure/continuation
implementation is already included; no component was merged again.

The baseline `scripts/audit-ide.mjs` executed against the pinned BBCSDL tree,
verifying both original blobs. Its summary remains 74 attempts, 74 refusals,
zero C outputs across 36 targets plus native binary64. SDLIDE first reports
physical 4882:52, the percent sign in `DIM pal{0%(15)}`; TouchIDE first reports
397:64, its continued `ON CLOSE` handler. The full baseline is already retained
in [the prior merged audit](../ide-packaging-20261203/validation/ide-audit-current-main.json).
These first diagnostics arise from the scanner pass. They are not a complete
inventory or the first source-order execution dependency.

## Independently observed numeric member behavior

The pinned native BBCSDL oracle completed the following original reduced source:

```basic
DIM pal{0%(15)}
pal.0%(5)=17
PRINT ;pal.0%(0);":";pal.0%(5);":";pal.0%(15)
```

Exact output: `0:17:0\r\n`, successful completion. Thus these are addressable
members, not inherently anonymous raw padding. Additional completed probes
cover distinct `0%`/`00%`/`01%`/`1%` spellings, digit-leading text/string
names, nested numeric members, copies, prototypes and scope. Fixed regression
fixtures will preserve their complete sources and output anchors.

Reference: BBCSDL `6c302988ee2a08c5f9a65fa3eb8e76bcacc6079f`, native runtime
receipt SHA-256 `06af268aa11db7ddaabbee9b0b13d29204c2e2c1c303ef47f79c0c90dc6f4394`.
The existing interpreter is only a behavioral oracle; compiler implementation
remains original BSD-3-Clause and imports no interpreter tokenizer/evaluator.

## Qualification boundary

The local executor became unavailable after baseline and oracle work, before
candidate implementation testing. The original complete local probe artifacts
were written but cannot currently be read back. This checkpoint preserves the
observations recoverable from the completed tool outputs; it does not claim
a preserved complete local log or candidate test success. Work continues through
GitHub, with hosted tests required to establish implementation behavior.

No provider pins, native runtime, resource package or release was changed.
Raw addresses/layout, SYS/native ABI, dynamic library/program operations and
asynchronous events remain outside the compiler contract. The seven desktop
SDL runtime routes and their packaging evidence retain their separate scope.

The trusted policy remains `.github/scripts/auto-merge.mjs`, blob
`27236640b62acc76441520f783006794b71037f9` from the base. Code changes require
all selected current-head/current-main jobs and immutable checkout identities.
No merge, release or downstream repin is authorized by the baseline evidence.
