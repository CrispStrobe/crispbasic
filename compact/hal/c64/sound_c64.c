/* sound_c64.c -- SOUND on the SID (HAL_HAS_SOUND).

   Channel bits 1/2/4 (the CPC's A/B/C) are SID voices 1/2/3, each a pulse
   wave at 50% duty (the square wave of the CPC's sound chip). The tone
   period is the CPC's: f = 1 MHz / (16 * period) = 62500 / period Hz, which
   on a PAL SID (985,248 Hz clock, f = F * clock / 2^24) is the frequency
   register F = 62500 * 2^24 / 985248 / period = 1064276 / period (an NTSC
   machine plays 3.8% sharp). Period 0 is silence for the duration; periods
   below 17 play the highest SID frequency. Volume 0-15 is the voice's
   sustain level (attack, decay and release are the fastest, the master
   volume is 15), so the three voices keep their own volumes.

   The duration (1/100 s; 0 means 2 s, the CPC's length without an envelope)
   runs in the background: kernal.s chains a countdown in jiffies (1/60 s)
   per voice into the KERNAL's IRQ vector, which gates the voice off at zero.
   Like the CPC firmware's queue of one, SOUND waits while a voice it names
   is still playing. Bits 8-128 (rendezvous, hold, flush) are ignored. */
#include "cbasic.h"

extern volatile u16 snd_left[3];                    /* kernal.s: jiffies left */

#define SID    ((volatile u8 *)0xD400)
#define SIDVOL (*(volatile u8 *)0xD418)

void hal_sound(u8 channel, u16 period, u16 duration_cs, u8 volume)
{
    static volatile u8 *r;
    static u8 v;
    static u16 f, j, busy;
    channel &= 7;
    if (!duration_cs) duration_cs = 200;
    j = (u16)(((u32)duration_cs * 3 + 4) / 5);      /* 1/100 s -> 1/60 s */
    f = !period ? 0 : period < 17 ? 0xFFFF : (u16)(1064276UL / period);
    for (v = 0; v < 3; v++)
        if (channel & (1 << v))
            do {                                    /* read whole, not torn by the IRQ */
                __asm__("sei");
                busy = snd_left[v];
                __asm__("cli");
            } while (busy);
    SIDVOL = 0x0F;                                  /* master volume, no filter */
    for (v = 0, r = SID; v < 3; v++, r += 7) {
        if (!(channel & (1 << v))) continue;
        r[4] = 0x40;                          /* gate off: restart the note */
        r[0] = (u8)f;
        r[1] = (u8)(f >> 8);
        r[2] = 0;
        r[3] = 8;                             /* pulse width $800: 50% */
        r[5] = 0;                             /* attack 2 ms, decay 6 ms */
        r[6] = (u8)(volume << 4);             /* sustain = volume, release 6 ms */
        __asm__("sei");
        snd_left[v] = j;
        if (f) r[4] = 0x41;                   /* pulse, gate on */
        __asm__("cli");
    }
}
