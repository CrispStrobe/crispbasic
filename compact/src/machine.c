/* machine.c -- screen, graphics, sound and clock keywords: MODE, INK,
   BORDER, PEN, PAPER, LOCATE, PLOT, DRAW, MOVE, SOUND and the functions
   TIME and INKEY$. Thin wrappers over the optional HAL hooks (hal.h); the
   argument order and ranges follow the documented Locomotive BASIC forms.
   Without a hook a statement still checks its arguments and does nothing.
   Cold code (ROM 2 when banked). */
#include "cbasic.h"

#ifndef HAL_HAS_GRAPHICS
#define hal_mode(m)      ((void)(m))
#define hal_ink(p, c)    ((void)(p), (void)(c))
#define hal_border(c)    ((void)(c))
#define hal_pen(p)       ((void)(p))
#define hal_paper(p)     ((void)(p))
#define hal_locate(x, y) ((void)(x), (void)(y))
#define hal_gpen(p)      ((void)(p))
#define hal_move(x, y)   ((void)(x), (void)(y))
#define hal_plot(x, y)   ((void)(x), (void)(y))
#define hal_draw(x, y)   ((void)(x), (void)(y))
#endif

/* an integer argument in lo..hi, else "Improper argument" */
static s16 arg(s16 lo, s16 hi)
{
    s16 v = eval_int();
    if (v < lo || v > hi) error(E_ARG);
    return v;
}

static u8 comma(void)
{
    if (*tp != ',') return 0;
    tp++;
    return 1;
}

void do_machine(u8 tok)
{
    s16 a, b, d, v;
    switch (tok) {
    case K_MODE:                                /* MODE n */
        a = arg(0, 2);
        hal_mode((u8)a);
        col = 0;
        return;
    case K_INK:                                 /* INK pen,colour[,flash colour] */
        a = arg(0, 15);
        expect(',');
        b = arg(0, 26);
        if (comma()) arg(0, 26);                /* flashing: not supported, ignored */
        hal_ink((u8)a, (u8)b);
        return;
    case K_BORDER:                              /* BORDER colour[,flash colour] */
        a = arg(0, 26);
        if (comma()) arg(0, 26);
        hal_border((u8)a);
        return;
    case K_PEN:                                 /* PEN pen */
        hal_pen((u8)arg(0, 15));
        return;
    case K_PAPER:                               /* PAPER pen */
        hal_paper((u8)arg(0, 15));
        return;
    case K_LOCATE:                              /* LOCATE column,row (from 1) */
        a = arg(1, 255);
        expect(',');
        b = arg(1, 255);
        hal_locate((u8)a, (u8)b);
        col = (u8)(a - 1);
        return;
    case K_SOUND:                               /* SOUND channels,period[,duration[,volume[,...]]] */
        a = arg(1, 255);
        expect(',');
        b = arg(0, 4095);
        d = 20; v = 12;
        if (comma()) {
            d = eval_int();
            if (d < 0) error(E_ARG);            /* envelope repeats: no envelopes yet */
            if (comma()) {
                v = arg(0, 15);
                while (comma()) arg(0, 127);    /* envelopes, noise: accepted, ignored */
            }
        }
#ifdef HAL_HAS_SOUND
        hal_sound((u8)a, (u16)b, (u16)d, (u8)v);
#else
        (void)v;
#endif
        return;
    }
    /* PLOT / DRAW / MOVE x,y[,pen] */
    a = eval_int();
    expect(',');
    b = eval_int();
    if (comma()) hal_gpen((u8)arg(0, 15));
    if (tok == K_PLOT) hal_plot(a, b);
    else if (tok == K_DRAW) hal_draw(a, b);
    else hal_move(a, b);
}

void fn_machine(u8 tok)
{
    val *v;
    u8 ch;
    int k = -1;
    if (tok == K_TIME) {
        if (vsp >= VSTK) error(E_COMPLEX);
        v = &vstk[vsp++];
        v->t = 0;
#ifdef HAL_HAS_TIME
        f_from_u32(v->b, hal_time(), 0);
#else
        f_zero(v->b);
#endif
        return;
    }
#ifdef HAL_HAS_INKEY                            /* INKEY$: one key or "" */
    k = hal_inkey();
#endif
    if (k < 0) { str_push(arena, 0); return; }
    ch = (u8)k;
    push_str_copy(&ch, 1);
}
