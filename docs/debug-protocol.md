# CrispBASIC Source-Level Debug Protocol (v1)

CrispBASIC provides an opt-in, clean-room (`BSD-3-Clause`) source-level
debugging and stepping protocol for compiled native C99 programs
(`compileSource(source, {target: 'native', debug: true})`).

Non-debug compilations (`debug: false`, the default) emit zero debug hooks and
retain identical generated C output and performance.

## Transport

When the compiled debug binary is launched by `createCompiledDebugSession()`,
the host supplies two OS pipe file descriptors via environment variables:

- `CRISPBASIC_DBG_EVT_FD`: child-to-host JSON-lines event stream (default fd `3`)
- `CRISPBASIC_DBG_CMD_FD`: host-to-child JSON-lines command stream (default fd `4`)

If these environment variables are not set, the binary executes normally without
pausing.

## Commands (Host -> Debuggee)

Each command is a single UTF-8 JSON object terminated by `\n`:

| Command | Fields | Behavior |
| --- | --- | --- |
| `setBreakpoints` | `lines: number[]` | Replaces the active set of physical source-line breakpoints (up to 64). |
| `continue` | — | Resumes execution until the next breakpoint or program exit. |
| `step` | — | Steps to the next statement boundary (steps into `PROC`/`FN`). |
| `next` | — | Steps to the next statement boundary at or above the current call depth (step over). |
| `stepOut` | — | Resumes until call depth drops below the current depth (or a breakpoint hits). |
| `inspect` | — | Emits a `variables` snapshot of all currently defined scalar BASIC variables. |
| `terminate` | — | Exits the debuggee cleanly without running further statements. |

## Events (Debuggee -> Host)

Each event is a single UTF-8 JSON object terminated by `\n`:

- `{"event":"stopped","reason":"entry"|"breakpoint"|"step","line":N,"basicLine":M,"depth":D}`
- `{"event":"variables","variables":[{"name":"x%","kind":"int32","value":42}, ...]}`
- `{"event":"exited","exitCode":N}`

Every `stopped` event flushes C `stdout` first so host output reflects all
statements executed prior to the pause.
