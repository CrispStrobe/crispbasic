// SPDX-License-Identifier: BSD-3-Clause
// The host owns guest RAM. No host or WASM address crosses this interface.
export const guestRuntime = String.raw`
#define CB_GUEST(name) __attribute__((import_module("crispbasic_6502"), import_name(name)))
CB_GUEST("alloc") extern int32_t cb_guest_alloc(int32_t);
CB_GUEST("load") extern int32_t cb_guest_load(int32_t, int32_t, int32_t);
CB_GUEST("store") extern int32_t cb_guest_store(int32_t, int32_t, int32_t, int32_t);
CB_GUEST("emit") extern int32_t cb_guest_emit(int32_t, int32_t, int32_t, int32_t, int32_t,
    int32_t, int32_t, int32_t, int32_t);
CB_GUEST("call") extern int32_t cb_guest_call(int32_t, int32_t, int32_t, int32_t, int32_t, int32_t);
static int32_t cb_guest_opt = 3, cb_guest_deferred;
static int32_t cb_guest_int(cb_value v) {
    int64_t n = cb_as_int64(v);
    if (n < INT32_MIN || n > INT32_MAX) cb_fail("guest operand exceeds signed 32 bits");
    return (int32_t)n;
}
static cb_value cb_guest_symbol(cb_var *v) {
    if (!v->defined && !(cb_guest_opt & 2)) {
        cb_guest_deferred = 1;
        return cb_integer_value(0);
    }
    return cb_get(v);
}
static void cb_guest_label(cb_var *label, cb_var *p, int32_t *phase) {
    int32_t pc = cb_guest_int(cb_get(p));
    if (pc < 0 || pc > 65535) cb_fail("assembler label outside guest memory");
    if (cb_guest_opt & 2) {
        if (*phase >= 0 && *phase != pc) cb_fail("assembler label moved between passes");
        *phase = -1;
    } else *phase = pc;
    cb_set(label, cb_integer_value(pc));
}
static void cb_guest_option(cb_value v) {
    cb_guest_opt = cb_guest_int(v);
    if (cb_guest_opt < 0 || cb_guest_opt > 7) cb_fail("expected OPT 0 to 7");
}
static void cb_guest_bytecode(cb_var *p, cb_var *o, int32_t id, cb_value operand,
                              int32_t line, int32_t basic, int32_t column) {
    int32_t pc = cb_guest_int(cb_get(p));
    int32_t dest = (cb_guest_opt & 4) ? cb_guest_int(cb_get(o)) : pc;
    cb_string *s = id == -5 ? cb_text(operand) : NULL;
    size_t index, count = s ? s->length : 1;
    if (count > 65536 || pc < 0 || dest < 0 || pc > 65535 || dest > 65535 ||
        count > 65536u - (unsigned)pc || count > 65536u - (unsigned)dest)
        cb_fail("assembler address out of bounds");
    for (index = 0; index < count; ++index) {
        int32_t n = s ? s->data[index] : cb_guest_int(operand);
        int32_t width = cb_guest_emit(s ? -1 : id, pc, dest, cb_guest_opt, n, cb_guest_deferred,
                                      line, basic, column);
        if (cb_guest_opt & 1) {
            int32_t i;
            char buf[16];
            snprintf(buf, sizeof buf, "%04X", (unsigned)pc);
            cb_bytes((const unsigned char *)buf, 4);
            for (i = 0; i < width; ++i) {
                snprintf(buf, sizeof buf, " %02X", (unsigned)cb_guest_load(dest, i, 1));
                cb_bytes((const unsigned char *)buf, 3);
            }
            cb_newline();
        }
        pc += width;
        dest += width;
    }
    cb_release(operand);
    cb_set(p, cb_integer_value(pc));
    if (cb_guest_opt & 4) cb_set(o, cb_integer_value(dest));
}
static cb_value cb_guest_read_string(int32_t base) {
    unsigned char data[256];
    int32_t n;
    for (n = 0; n < 256; ++n) {
        int32_t ch = cb_guest_load(base, n, 1);
        if (ch == 13) return cb_string_value(data, (size_t)n);
        data[n] = (unsigned char)ch;
    }
    cb_fail("unterminated 6502 string");
    return cb_integer_value(0);
}
static void cb_guest_write_string(int32_t base, cb_value value) {
    cb_string *s = cb_text(value);
    size_t i;
    if (base < 0 || base >= 65536 || s->length > 255 || s->length >= 65536u - (unsigned)base)
        cb_fail("6502 string exceeds memory or 255 bytes");
    for (i = 0; i < s->length; i++) cb_guest_store(base, (int32_t)i, 1, s->data[i]);
    cb_guest_store(base, (int32_t)i, 1, 13);
    cb_release(value);
}
`;
