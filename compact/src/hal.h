/* hal.h -- the hardware abstraction layer of CrispBASIC Compact.

   The interpreter core (compact/src) is portable C89 and talks to the
   machine only through the functions below. A port supplies one HAL file
   (compact/hal/<port>/hal_<port>.c) that implements them and calls
   basic_main() once the machine is set up.

   Required by every port:
     hal_putc   write one character to the console. The core sends "\r\n"
                for a new line and '\f' for CLS; a HAL may drop the '\r'.
     hal_getc   read one character from the console, blocking. Returns -1
                at end of input (host builds reading a pipe or a file);
                the REPL then returns from basic_main().
     hal_mark   called when RUN starts and when the program stops. A no-op
                on real ports; the CPC test harness sets a breakpoint on it
                to time benchmarks to the CPU tick.

   Optional hooks, each enabled by a compile-time feature macro. Without
   one, the keywords that use it still parse and check their arguments and
   then do nothing (TIME reads 0, INKEY$ reads ""), so programs written for
   a richer port still run.
     HAL_HAS_TIME      u32 hal_time(void): a free-running counter in 1/300 s,
                       wrapping (the CPC convention). TIME.
     HAL_HAS_INKEY     int hal_inkey(void): the next key typed, or -1 at
                       once if there is none (never waits). INKEY$.
     HAL_HAS_GRAPHICS  screen and graphics (CLS, MODE, INK, BORDER, PEN,
                       PAPER, LOCATE, PLOT, DRAW, MOVE):
                         hal_cls()             clear the text screen, cursor home
                         hal_mode(m)           screen mode 0..2 (clears)
                         hal_ink(pen, colour)  pen 0..15 to colour 0..26
                         hal_border(colour)    border colour 0..26
                         hal_pen(pen)          text pen
                         hal_paper(pen)        text paper (background)
                         hal_locate(x, y)      text cursor, 1-based column/row
                         hal_gpen(pen)         graphics pen
                         hal_move(x, y)        graphics position
                         hal_plot(x, y)        point at x, y (becomes position)
                         hal_draw(x, y)        line from the position to x, y
                       Graphics coordinates: origin bottom left, 640x400
                       logical units whatever the screen resolution.
                       Without it CLS prints '\f'.
     HAL_HAS_SOUND     hal_sound(channel, period, duration_cs, volume):
                       channel bits 1/2/4 = A/B/C, tone period 0..4095 as
                       the sound chip takes it, duration in 1/100 s,
                       volume 0..15. May wait while the channel is busy.
                       SOUND. Without HAL_HAS_ENVELOPES, SOUND's envelope
                       and noise arguments are checked and ignored, and
                       ENV and ENT do nothing.
     HAL_HAS_ENVELOPES (with HAL_HAS_SOUND) envelopes and noise; the core
                       then calls hal_sound_env instead of hal_sound:
                         hal_sound_env(channel, period, duration, volume,
                                       envelope, tone envelope, noise)
                           as hal_sound, but duration 0 = as long as the
                           volume envelope, < 0 = that envelope repeated
                           -duration times; envelopes 0..15 (0 = none),
                           noise period 0..31 (0 = none), tone period 0 =
                           no tone; channel bits 8..128 (rendezvous, hold,
                           flush) passed on.
                         hal_envelope(tone, n, data)
                           define volume (tone 0, ENV) or tone (tone 1,
                           ENT) envelope n 1..15. data: 16 bytes, section
                           count (bit 7: a tone envelope repeats), then up
                           to 5 sections of 3 bytes: step count, step size,
                           pause (1/100 s); ENV "=shape,period" sections as
                           &80+shape, period (2); ENT "=period,pause" as
                           &F0+period high, period low, pause. The layout
                           the CPC firmware takes.
     HAL_ECHO          the console does not echo typed keys: the core echoes
                       each accepted character of an input line with
                       hal_putc and handles DEL/backspace (127 or 8) itself.
                       Ports reading a terminal or a pipe leave it off.
     HAL_HAS_BREAK     u8 hal_break(void): nonzero when the user wants to stop
                       the running program (ESC, RUN/STOP). Polled when the
                       run loop moves to another line and when NEXT loops, so
                       it should be cheap; prints "Break in <line>".
     HAL_HAS_PEEKPOKE  u8 hal_peek(u16 addr), void hal_poke(u16 addr, u8 v):
                       enable the PEEK(addr) function and the POKE addr,value
                       statement (addresses 0..65535, also -32768..-1). */
#ifndef CBASIC_HAL_H
#define CBASIC_HAL_H

void hal_putc(char c);
int  hal_getc(void);
void hal_mark(void);

void basic_main(void);   /* the REPL; provided by the core (stmt.c) */

#ifdef HAL_HAS_TIME
u32  hal_time(void);
#endif
#ifdef HAL_HAS_INKEY
int  hal_inkey(void);
#endif
#ifdef HAL_HAS_GRAPHICS
void hal_cls(void);
void hal_mode(u8 mode);
void hal_ink(u8 pen, u8 colour);
void hal_border(u8 colour);
void hal_pen(u8 pen);
void hal_paper(u8 pen);
void hal_locate(u8 x, u8 y);
void hal_gpen(u8 pen);
void hal_move(s16 x, s16 y);
void hal_plot(s16 x, s16 y);
void hal_draw(s16 x, s16 y);
#endif
#ifdef HAL_HAS_SOUND
void hal_sound(u8 channel, u16 period, u16 duration_cs, u8 volume);
#endif
#ifdef HAL_HAS_ENVELOPES
void hal_sound_env(u8 channel, u16 period, s16 duration, u8 volume, u8 env, u8 ent, u8 noise);
void hal_envelope(u8 tone, u8 n, const u8 *data);
#endif
#ifdef HAL_HAS_BREAK
u8   hal_break(void);
#endif
#ifdef HAL_HAS_PEEKPOKE
u8   hal_peek(u16 addr);
void hal_poke(u16 addr, u8 v);
#endif

#endif
