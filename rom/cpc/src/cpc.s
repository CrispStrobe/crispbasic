; SPDX-License-Identifier: BSD-3-Clause
; CrispBASIC CPC: the Amstrad CPC platform layer for the BBCZ80 interpreter.
; Implements BBCZ80's OS interface (OSWRCH, OSLINE, ... as documented in its
; CMOS.Z80 comments) and its graphics statement hooks on top of the
; documented CPC firmware jumpblock, so it runs on the Open CPC firmware
; (CrispStrobe/open-cpc-firmware) as well as on any firmware with these
; entries. Written for Brickwright; not derived from Amstrad code.

        .module cpc

        .globl  OSINIT, OSRDCH, OSWRCH, OSLINE, OSKEY, PROMPT, CLRSCN, PUTCSR, GETCSR
        .globl  GETIME, PUTIME, TRAP, LTRAP, RESET, BYE, OSCLI, OSCALL
        .globl  OSOPEN, OSSHUT, OSBGET, OSBPUT, OSSTAT, GETEXT, GETPTR, PUTPTR, OSLOAD, OSSAVE
        .globl  CLG, COLOUR, DRAW, ENVEL, GCOL, MODE, MOVE, PLOT, SOUND, PUTIMS, CIRCLE
        .globl  ELLIPS, FILL, MOUSE, ORIGIN, RECTAN, LINE, TINT, WAIT, SYS, CSRON, CSROFF
        .globl  ADVAL, POINT, GETIMS, TINTFN, MODEFN, WIDFN, ASSEM
        .globl  START, XEQ, EXPRI, COMMA, EXTERR, ESCAPE, ACCS, USER, COUNT

; Documented firmware jumpblock entries used here
KM_WAIT_CHAR    = 0xBB06
KM_READ_CHAR    = 0xBB09
KM_TEST_KEY     = 0xBB1E
TXT_OUTPUT      = 0xBB5A
TXT_CLEAR_WIN   = 0xBB6C
TXT_SET_CURSOR  = 0xBB75
TXT_GET_CURSOR  = 0xBB78
GRA_MOVE_ABS    = 0xBBC0
GRA_SET_PEN     = 0xBBDE
GRA_PLOT_ABS    = 0xBBEA
GRA_LINE_ABS    = 0xBBF6
SCR_SET_MODE    = 0xBC0E
SCR_SET_INK     = 0xBC32
KL_TIME_PLEASE  = 0xBD0D

CR              = 13
LF              = 10
ESC             = 0x1B
ESC_KEY         = 66            ; key number of ESC (column 8, line 2)
HIMEM_TOP       = 0xB700        ; below the firmware's RAM

; Layer variables, just above HIMEM
esc_flag        = 0xB780        ; bit 7 set: ESCape pending
trap_cnt        = 0xB781
time_base       = 0xB784        ; firmware tick count at TIME = 0

; ---- ROM header: a foreground ROM, entered at &C006 -----------------------
        .area   _HEADER (ABS)
        .org    0xC000
        .db     0, 0, 5, 0      ; type 0 (foreground), mark, version, modification
        .dw     0xC000          ; external command names: an empty list (the 0 above)
        jp      START

        .area   _CODE

; ---- OS interface ------------------------------------------------------------
; OSINIT: DE = HIMEM, HL = PAGE, Z set (no auto-run).
OSINIT:
        xor     a
        ld      (esc_flag), a
        ld      a, #20
        ld      (trap_cnt), a
        call    KL_TIME_PLEASE
        ld      (time_base), hl
        ld      (time_base + 2), de
        ld      a, #CR
        ld      (ACCS), a       ; empty command tail
        ld      de, #HIMEM_TOP
        ld      hl, #USER
        xor     a
        ret

; OSWRCH: A = character; destroys nothing. 12 clears the screen.
OSWRCH:
        cp      #12
        jp      nz, TXT_OUTPUT
        jp      TXT_CLEAR_WIN

; OSRDCH: A = next character; ESC also raises the ESCape flag.
OSRDCH:
        call    KM_WAIT_CHAR
        cp      #ESC
        ret     nz
        push    af
        ld      a, #0x80
        ld      (esc_flag), a
        pop     af
        ret

; OSKEY: HL = time limit in centiseconds. Carry set and A = key if one came,
; carry clear on time-out. Destroys A, H, L, F.
OSKEY:
        push    bc
        push    de
        ld      b, h
        ld      c, l
oskey_loop:
        call    KM_READ_CHAR
        jr      c, oskey_got
        ld      a, b
        or      c
        jr      z, oskey_none
        call    wait_cs
        dec     bc
        jr      oskey_loop
oskey_got:
        cp      #ESC
        jr      nz, oskey_ok
        ld      a, #0x80
        ld      (esc_flag), a
        ld      a, #ESC
oskey_ok:
        pop     de
        pop     bc
        scf
        ret
oskey_none:
        pop     de
        pop     bc
        or      a
        ret

; wait about one centisecond (three 300 Hz ticks)
wait_cs:
        call    wait_tick
        call    wait_tick
wait_tick:
        push    bc
        push    de
        push    hl
        call    KL_TIME_PLEASE
        ld      c, l
wt_loop:
        call    KL_TIME_PLEASE
        ld      a, l
        cp      c
        jr      z, wt_loop
        pop     hl
        pop     de
        pop     bc
        ret

; OSLINE: read a line into the buffer at HL (L = 0), terminated by CR; A = 0.
OSLINE:
        ld      b, #0
osl_loop:
        call    OSRDCH
        cp      #ESC
        jr      z, osl_escape
        cp      #CR
        jr      z, osl_end
        cp      #0x7F
        jr      z, osl_delete
        cp      #8
        jr      z, osl_delete
        cp      #32
        jr      c, osl_loop     ; other control keys are ignored
        ld      c, a
        ld      a, b
        cp      #254
        jr      nc, osl_loop    ; buffer full
        ld      a, c
        ld      (hl), a
        inc     hl
        inc     b
        call    OSWRCH
        jr      osl_loop
osl_delete:
        ld      a, b
        or      a
        jr      z, osl_loop
        dec     hl
        dec     b
        ld      a, #0x7F        ; firmware: back one and blank it
        call    OSWRCH
        jr      osl_loop
osl_end:
        ld      (hl), #CR
        ld      a, #CR
        call    OSWRCH
        ld      a, #LF
        call    OSWRCH
        xor     a
        ret
osl_escape:
        ld      (hl), #CR
        jr      LTRAP

PROMPT:
        ld      a, #62          ; '>'
        jp      OSWRCH

CLRSCN:
        jp      TXT_CLEAR_WIN

; PUTCSR: DE = column, HL = row (both from 0).
PUTCSR:
        ld      a, l
        inc     a
        ld      l, a
        ld      a, e
        inc     a
        ld      h, a
        jp      TXT_SET_CURSOR

; GETCSR: DE = column, HL = row (both from 0).
GETCSR:
        call    TXT_GET_CURSOR
        ld      a, h
        dec     a
        ld      e, a
        ld      d, #0
        ld      a, l
        dec     a
        ld      l, a
        ld      h, #0
        ret

; GETIME: DEHL = centiseconds since TIME was last set.
GETIME:
        call    KL_TIME_PLEASE
        ld      bc, (time_base)
        or      a
        sbc     hl, bc
        ex      de, hl
        ld      bc, (time_base + 2)
        sbc     hl, bc
        ex      de, hl
        ; DEHL = ticks / 3
        xor     a
        ld      b, #32
gt_div:
        add     hl, hl
        rl      e
        rl      d
        rla
        cp      #3
        jr      c, gt_next
        sub     #3
        inc     l
gt_next:
        djnz    gt_div
        ret

; PUTIME: DEHL = new value of TIME in centiseconds.
PUTIME:
        push    de              ; DEHL * 3
        push    hl
        add     hl, hl
        ex      de, hl
        adc     hl, hl
        ex      de, hl
        pop     bc
        add     hl, bc
        ex      de, hl
        pop     bc
        adc     hl, bc
        ex      de, hl
        push    de              ; base = ticks - DEHL * 3
        push    hl
        call    KL_TIME_PLEASE
        pop     bc
        or      a
        sbc     hl, bc
        ex      de, hl
        pop     bc
        sbc     hl, bc
        ex      de, hl
        ld      (time_base), hl
        ld      (time_base + 2), de
        ret

; TRAP: every 20th call look at the ESC key; then as LTRAP.
TRAP:
        ld      hl, #trap_cnt
        dec     (hl)
        jr      nz, LTRAP
        ld      (hl), #20
        push    bc
        ld      a, #ESC_KEY
        call    KM_TEST_KEY
        pop     bc
        jr      z, LTRAP
        ld      a, #0x80
        ld      (esc_flag), a
; LTRAP: abort with "Escape" if the flag is set.
LTRAP:
        ld      a, (esc_flag)
        or      a
        ret     p
        xor     a
        ld      (esc_flag), a
        jp      ESCAPE

RESET:
OSCALL:
        ret

BYE:
        rst     0x00

OSCLI:
        ld      a, #254
        call    EXTERR
        .ascii  "Bad command"
        .db     0

; No filing system yet.
OSOPEN:
        xor     a               ; channel 0: cannot open
        ret
OSSHUT:
        ret
OSBGET:
OSBPUT:
OSSTAT:
GETEXT:
GETPTR:
PUTPTR:
        ld      a, #222
        call    EXTERR
        .ascii  "Channel"
        .db     0
OSLOAD:
OSSAVE:
        ld      a, #214
        call    EXTERR
        .ascii  "No filing system"
        .db     0

; ---- statements -------------------------------------------------------------
; MODE n
MODE:
        call    EXPRI
        exx
        ld      a, l
        call    SCR_SET_MODE
        xor     a
        ld      (COUNT), a
        jp      XEQ

; CLG: clear the screen
CLG:
        call    TXT_CLEAR_WIN
        jp      XEQ

; GCOL [mode,] colour: set the graphics pen
GCOL:
        call    EXPRI
        exx
        ld      a, (iy)
        cp      #44             ; ','
        jr      nz, gcol_set
        inc     iy
        call    EXPRI
        exx
gcol_set:
        ld      a, l
        call    GRA_SET_PEN
        jp      XEQ

; COLOUR ink, colour: set an ink to a firmware colour (one argument: ignored)
COLOUR:
        call    EXPRI
        exx
        ld      a, (iy)
        cp      #44
        jr      nz, colour_done
        inc     iy
        push    hl
        call    EXPRI
        exx
        ld      b, l
        ld      c, l
        pop     hl
        ld      a, l
        call    SCR_SET_INK
colour_done:
        jp      XEQ

; x, y -> DE = x, HL = y
two_args:
        call    EXPRI
        exx
        push    hl
        call    COMMA
        call    EXPRI
        exx
        pop     de
        ret

MOVE:
        call    two_args
        call    GRA_MOVE_ABS
        jp      XEQ

DRAW:
        call    two_args
        call    GRA_LINE_ABS
        jp      XEQ

; PLOT k, x, y: 4 moves, 69 plots a point, anything else draws a line
PLOT:
        call    EXPRI
        exx
        ld      a, l
        push    af
        call    COMMA
        call    two_args
        pop     af
        cp      #4
        jr      z, plot_move
        cp      #69
        jr      z, plot_point
        call    GRA_LINE_ABS
        jp      XEQ
plot_move:
        call    GRA_MOVE_ABS
        jp      XEQ
plot_point:
        call    GRA_PLOT_ABS
        jp      XEQ

; WAIT n: pause for n centiseconds
WAIT:
        call    EXPRI
        exx
        ld      b, h
        ld      c, l
wait_loop:
        ld      a, b
        or      c
        jr      z, wait_done
        call    wait_cs
        dec     bc
        call    LTRAP
        jr      wait_loop
wait_done:
        jp      XEQ

CSRON:
CSROFF:
        jp      XEQ

; Not yet available on the CPC
SOUND:
ENVEL:
CIRCLE:
ELLIPS:
FILL:
MOUSE:
ORIGIN:
RECTAN:
LINE:
TINT:
SYS:
ADVAL:
POINT:
GETIMS:
PUTIMS:
TINTFN:
MODEFN:
WIDFN:
ASSEM:
        xor     a
        call    EXTERR
        .ascii  "Sorry"
        .db     0
