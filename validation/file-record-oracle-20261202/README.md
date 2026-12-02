# Default file-record oracle observations — 2026-12-02

This evidence branch independently records the pinned native interpreter's
default `PRINT#` / `INPUT#` file format and evaluation order. It does not
qualify a generated-C implementation. The fixture-only source commit is
[`5ea2a00e45005ca5ed74e04bce607c7387cf94e0`](https://github.com/CrispStrobe/crispbasic/commit/5ea2a00e45005ca5ed74e04bce607c7387cf94e0),
tree `af4332a98151aeb2329786698bbf2d613db6fe09`, based on public main
`7039cfc71244b340274905fa7d93f06b7da0b8d7`.

The 56 fixed fixtures in
[`tests/compiler-file-record-corpus.mjs`](../../tests/compiler-file-record-corpus.mjs)
all passed. Every source, console output and created/unchanged file is checked
against its own fixed anchor, independently of any compiler implementation.
The receipt retains each normalized source digest, byte length, file digest,
console output and BASIC error, including eight unhandled `ERR 20` cases.

## Oracle identity

- Upstream: `6c302988ee2a08c5f9a65fa3eb8e76bcacc6079f`, matching `upstream.lock.json`.
- Native target: Linux x64; build receipt copied unchanged to `native-build.json`.
- Executable SHA-256: `11f95e1e52b8067ba3596ddfa2b576aff89d9879d7b4aea7d7dffca27f3ca38e`.
- This executable was reused from the prior corpus reference build. Its bytes
  match the adjacent receipt; this record does not claim a fresh native build.
- Every run uses a fresh process, isolated temporary regular file, five-second
  timeout and one-MiB console-output budget.

## Observed default format

Numbers have an untagged five-byte representation: a little-endian 31-bit
fraction and sign word, then a biased exponent. The independent literal
anchors include `1 = 0000000080`, `-1 = 0000008080`,
`1/3 = abaaaa2a7e`, `PI = a2da0f4981`, and the tested rounding and exponent
boundaries. Input records with exponent zero decode the initial word as a
signed 32-bit integer. Missing bytes at EOF contribute zero and do not advance
the physical pointer. An oversized decoded value is consumed before assignment
to a smaller destination raises its conversion error.

String records write forward bytes followed by CR, including a one-byte record
for the empty string. They have no length prefix, reversal or type tag. Input
stops on CR or physical EOF; it retains LF, NUL and high bytes. Embedded CR
therefore splits input records. Fixed tests cover 65,535, 65,536 and 65,537 byte
strings. Separate exploratory probes also successfully wrote/read 70,000 bytes;
the fixture is deliberately bounded to the three boundary cases.

`PRINT#` and `INPUT#` capture and type-convert one channel primary before any
items. Empty item lists are valid and do not look up the numeric channel.
Parentheses are required around channel arithmetic. After a comma an item is
required, and semicolons are not record separators. Destination indices run
before reads, including nested `INPUT#`; expressions run before writes,
including nested `PRINT#`. Numeric encoding overflow precedes numeric-channel
lookup. Mutating the variable used as a channel does not redirect later items
in the same statement. Strings still look up the channel when writing their CR.

Caught encoding errors followed by `END` flush earlier buffered writes.
Uncaught encoding overflow leaves only previously completed 256-byte windows;
the current partial or exactly-full pending window remains unpublished. This
was the unresolved reason for the old `48bb900` codec proposal being withdrawn.
These eight anchors preserve that risk for the new implementation.

`*FLOAT64` and `*FLOAT80` exploration confirms that OS-selected alternate
numeric formats exist, while strings retain CR termination. They are outside
the proposed default-format compiled contract, and no alternate-mode fixture
is represented as generated-code qualification. Restricted WASM sessions have
no filesystem ABI and are not an oracle for these file operations.

## Replay

```sh
CRISP_BASIC_TEST_NATIVE_EXECUTABLE=/path/to/crispbasic-native \
  node validation/file-record-oracle-20261202/verify-native.mjs /tmp/record-replay.json
```

The runner verifies the binary against its adjacent `native-build.json` and
the current upstream lock before executing. It requires no network or private
corpus inputs. A failure propagates as a nonzero process exit. The saved
`native-observations.json` is the actual successful 56-case output.

This branch contains qualification records and is not an additional compiler
implementation branch to merge.
