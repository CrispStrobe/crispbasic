# CrispBASIC

CrispBASIC is a BBC BASIC development kit. It builds on Richard Russell’s
BBC BASIC for SDL (BBCSDL) interpreter and adds an independent compiler, a
command-line interface, embeddable runtimes, and tools for shipping and
debugging BASIC programs.

- **Run BASIC** from a terminal, in a desktop SDL application with graphics
  and sound, or in a restricted WebAssembly runtime in Node.js or a browser.
- **Compile BASIC** to C99 or compact C89, then build native executables,
  WebAssembly, retrocomputer programs or microcontroller firmware. The
  compiler supports a [documented subset](COMPILER.md#supported-language) of
  BBC BASIC. See the [current boundaries](COMPILER.md#refusals-and-current-boundaries)
  for language features and host operations that require the interpreter.
- **Edit and debug** in native builds of the original SDLIDE and TouchIDE.
  CrispBASIC also provides a source debugger for independently compiled code.
- **Package and embed** programs as standalone desktop applications or
  offline web bundles, or connect BASIC to Brickwright’s simulated devices.

## Download the IDEs

Get SDLIDE and TouchIDE for macOS 15, Linux or Windows 11 on x64 or ARM64
from [GitHub Releases](https://github.com/CrispStrobe/crispbasic/releases).
On macOS, each editor comes in its own app ZIP. On Linux and Windows, extract
the entire archive and run either launcher beside its shared resources.
[Installation and platform details](docs/ide-build-status.md)

## Run an example from source

On a supported native host, install Node.js 22 or later, Git, and the
[host build tools](PORTABILITY.md).

```sh
npm run build:native
node bin/crispbasic.mjs examples/hello.bas
node bin/crispbasic.mjs compile examples/structured.bas -o .build/structured
```

See the [examples](examples), [workflow guide](docs/workflows.md),
and [compiler target list](COMPILATION-TARGETS.md) for more routes.

## CrispLib

Optional [CrispLib](https://github.com/CrispStrobe/CrispLib) providers add
checksums, encoders, parsers and arithmetic routines. Use the separate
CrispLib-enabled WASM release archive or link individual providers into a
compiled BASIC program. [Provider setup](docs/workflows.md#use-crisplib-providers)

## Documentation and licensing

The [documentation index](docs/README.md) covers the CLI, language,
embedding APIs, platform support, and [CI and release procedures](docs/ci.md).
Original CrispBASIC code is [BSD-3-Clause](LICENSE). BBCSDL and PicoBB retain
their upstream zlib notices. [Third-party notices](THIRD-PARTY-NOTICES.md)
