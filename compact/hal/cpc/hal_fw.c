/* hal_fw.c -- CPC HAL on the firmware jumpblock, for the firmware-hosted
   build (build.sh cpc-fw): Open CPC firmware, or any CPC firmware with the
   documented entries, in the lower ROM; CrispBASIC Compact as a foreground
   ROM in upper slot 0 (hot core) plus slot 1 (cold code). The jumpblock
   calls themselves are in fw.s; this file has what is easier in C.
   Common code (RAM, see crt0_fw.s). */
#include "cbasic.h"

u8 fw_sound_queue(u8 *block);   /* fw.s: SOUND QUEUE, 1 = queued */

/* SOUND QUEUE takes a 9-byte block: channels, amplitude envelope, tone
   envelope, tone period (2), noise period, volume, duration (2, 1/100 s).
   The firmware refuses (carry clear) while a named channel is busy: wait. */
void hal_sound(u8 channel, u16 period, u16 duration_cs, u8 volume)
{
    static u8 block[9];
    block[0] = channel;
    block[1] = 0;
    block[2] = 0;
    block[3] = (u8)period;
    block[4] = (u8)(period >> 8);
    block[5] = 0;
    block[6] = volume;
    block[7] = (u8)duration_cs;
    block[8] = (u8)(duration_cs >> 8);
    while (!fw_sound_queue(block)) ;
}

void main(void)
{
    basic_main();               /* returns only at end of input: never here */
    for (;;) hal_getc();
}
