;; fw.s -- CrispBASIC Compact HAL calls into the CPC firmware jumpblock (the
;; documented entry addresses). Common code (RAM). SDCC __sdcccall(1): first
;; 8-bit argument in A, second in L; 16-bit arguments in HL, DE; 8-bit result
;; in A, 16-bit in DE, 32-bit in HL:DE (high:low).
        .module halfw
        .globl  _hal_putc, _hal_getc, _hal_mark, _hal_inkey, _hal_time
        .globl  _hal_cls, _hal_mode, _hal_ink, _hal_border, _hal_pen, _hal_paper
        .globl  _hal_locate, _hal_gpen, _hal_move, _hal_plot, _hal_draw
        .globl  _fw_sound_queue, _hal_waiting

KM_WAIT_CHAR    = 0xBB06
KM_READ_CHAR    = 0xBB09
TXT_OUTPUT      = 0xBB5A
TXT_CLEAR_WIN   = 0xBB6C
TXT_SET_CURSOR  = 0xBB75
TXT_SET_PEN     = 0xBB90
TXT_SET_PAPER   = 0xBB96
GRA_MOVE_ABS    = 0xBBC0
GRA_SET_PEN     = 0xBBDE
GRA_PLOT_ABS    = 0xBBEA
GRA_LINE_ABS    = 0xBBF6
SCR_SET_MODE    = 0xBC0E
SCR_SET_INK     = 0xBC32
SCR_SET_BORDER  = 0xBC38
SOUND_QUEUE     = 0xBCAA
KL_TIME_PLEASE  = 0xBD0D

        .area   _DATA
;; 1 while hal_getc waits for a key: the test harness types only then.
_hal_waiting::  .ds 1

        .area   _CODE
;; void hal_putc(char c): TXT OUTPUT obeys CR and LF separately, as the core
;; sends them. (The test harness breaks here to collect the output.)
_hal_putc:
        jp      TXT_OUTPUT

;; int hal_getc(void): KM WAIT CHAR
_hal_getc:
        ld      a, #1
        ld      (_hal_waiting), a
        call    KM_WAIT_CHAR
        ld      e, a
        ld      d, #0
        xor     a, a
        ld      (_hal_waiting), a
        ret

;; int hal_inkey(void): KM READ CHAR, -1 if no key
_hal_inkey:
        call    KM_READ_CHAR
        ld      e, a
        ld      d, #0
        ret     c
        ld      de, #0xFFFF
        ret

;; u32 hal_time(void): KL TIME PLEASE returns DEHL (DE high)
_hal_time:
        call    KL_TIME_PLEASE
        ex      de, hl
        ret

_hal_mark:
        nop                     ; breakpoint target for timing
        ret

_hal_cls:
        jp      TXT_CLEAR_WIN
_hal_mode:                      ; A = mode
        jp      SCR_SET_MODE
_hal_ink:                       ; A = pen, L = colour (both flash colours)
        ld      b, l
        ld      c, l
        jp      SCR_SET_INK
_hal_border:                    ; A = colour
        ld      b, a
        ld      c, a
        jp      SCR_SET_BORDER
_hal_pen:                       ; A = pen
        jp      TXT_SET_PEN
_hal_paper:                     ; A = pen
        jp      TXT_SET_PAPER
_hal_locate:                    ; A = column, L = row (from 1)
        ld      h, a
        jp      TXT_SET_CURSOR
_hal_gpen:                      ; A = pen
        jp      GRA_SET_PEN
_hal_move:                      ; HL = x, DE = y -> DE = x, HL = y
        ex      de, hl
        jp      GRA_MOVE_ABS
_hal_plot:
        ex      de, hl
        jp      GRA_PLOT_ABS
_hal_draw:
        ex      de, hl
        jp      GRA_LINE_ABS

;; u8 fw_sound_queue(u8 *block): HL = block; 1 if queued (carry set)
_fw_sound_queue:
        call    SOUND_QUEUE
        ld      a, #0
        rla
        ret
