; kernal.s -- KERNAL jump-table wrappers for the C64 HAL (ca65, cc65 fastcall:
; last argument in A/X, result in A/X, 32-bit results with the high word in sreg).
; Only the documented jump table ($FF81-$FFF3) and documented hardware registers
; are used, so this works on any KERNAL that implements the table.

        .export _k_chrout, _k_chrin, _k_getin, _k_plot_get, _k_plot_set
        .export _k_rdtim, _k_stopkey, _hal_mark, _k_nmi_off, _k_irq_on, _snd_left
        .importzp sreg

CHROUT  = $FFD2
CHRIN   = $FFCF
GETIN   = $FFE4
PLOT    = $FFF0
RDTIM   = $FFDE
NMINV   = $0318         ; NMI vector (RESTORE key)
CINV    = $0314         ; IRQ vector
NMIRAM  = $FFFA         ; hardware NMI vector, RAM under the KERNAL ROM
SIDCTL  = $D404         ; voice 1 control register (voice 2 +7, voice 3 +14)

        .code

; void k_chrout(u8 c)
_k_chrout:
        jmp CHROUT

; u8 k_chrin(void): next character of the current screen-editor input line
_k_chrin:
        jsr CHRIN
        ldx #0
        rts

; u8 k_getin(void): one key from the keyboard buffer, 0 if none
_k_getin:
        jsr GETIN
        ldx #0
        rts

; u16 k_plot_get(void): cursor row in the high byte, column in the low byte
_k_plot_get:
        sec
        jsr PLOT        ; X = row, Y = column
        tya
        rts

; void k_plot_set(u16 rowcol)
_k_plot_set:
        tay             ; column
        clc
        jmp PLOT        ; X = row already

; u32 k_rdtim(void): jiffy clock (1/60 s)
_k_rdtim:
        jsr RDTIM       ; A = low, X = middle, Y = high
        sty sreg
        ldy #0
        sty sreg+1
        rts

; u8 k_stopkey(void): 1 while RUN/STOP is held. Reads the keyboard matrix
; directly (CIA 1, row 7 column 7) instead of calling STOP ($FFE1), which on
; some KERNALs jumps into the BASIC ROM that is banked out under Compact.
_k_stopkey:
        php
        sei
        ldx $DC00
        lda #$7F
        sta $DC00
        lda $DC01
        stx $DC00
        plp
        ldx #0
        and #$80
        bne @up
        lda #1
        rts
@up:    txa
        rts

; void k_nmi_off(void): RESTORE does nothing while Compact runs (the KERNAL's
; NMI handler would warm-start the banked-out BASIC ROM).
_k_nmi_off:
        lda #<nmi_rti
        ldx #>nmi_rti
        sei
        sta NMINV
        stx NMINV+1
        sta NMIRAM      ; the same while graphics code banks the ROM out
        stx NMIRAM+1    ; (writes reach the RAM under the ROM)
        cli
        rts
nmi_rti:
        rti

; void k_irq_on(void): chain the SOUND duration countdown into the IRQ
; vector. Each KERNAL interrupt (60 Hz) counts the voices' jiffies down and
; gates a voice off when its count reaches zero.
_k_irq_on:
        sei
        lda CINV
        sta oldirq
        lda CINV+1
        sta oldirq+1
        lda #<irq
        sta CINV
        lda #>irq
        sta CINV+1
        cli
        rts

irq:    ldx #4          ; voice 3, 2, 1: offset 2 * voice
@voice: lda _snd_left,x
        ora _snd_left+1,x
        beq @next
        lda _snd_left,x
        bne @lo
        dec _snd_left+1,x
@lo:    dec _snd_left,x
        bne @next
        lda _snd_left+1,x
        bne @next
        ldy sidoff,x
        lda #$40        ; pulse, gate off: release
        sta SIDCTL,y
@next:  dex
        dex
        bpl @voice
        jmp (oldirq)

sidoff: .byte 0, 0, 7, 0, 14

        .bss
_snd_left:              ; u16 jiffies left per voice (sound_c64.c)
        .res 6
oldirq: .res 2

        .code

; void hal_mark(void): breakpoint target of the test harness (run start/stop)
_hal_mark:
        nop
        rts
