/* SPDX-License-Identifier: BSD-3-Clause */
/* Included by the browser BBCSDL interpreter. Only its BASIC thread touches
 * the interpreter's flags and statement position. */
enum { DEBUG_DISABLED, DEBUG_RUNNING, DEBUG_PAUSED, DEBUG_FINISHED };
enum { DEBUG_PAUSE = 1, DEBUG_CONTINUE, DEBUG_STEP, DEBUG_STOP };
static uint32_t debug_state, debug_command, debug_shutdown;
static int32_t debug_position;
static int debug_step;
int crisp_web_debug_active;

static void crisp_web_debug_begin(void)
{
    const char *enabled = getenv("CRISP_BASIC_DEBUG");
    crisp_web_debug_active = enabled && strcmp(enabled, "1") == 0;
    if (crisp_web_debug_active)
        __atomic_store_n(&debug_state, DEBUG_RUNNING, __ATOMIC_RELEASE);
}

static void crisp_web_debug_finish(void)
{
    if (crisp_web_debug_active)
        __atomic_store_n(&debug_state, DEBUG_FINISHED, __ATOMIC_RELEASE);
    crisp_web_debug_active = 0;
}

static void crisp_web_debug_check_stop(void)
{
    if (__atomic_load_n(&debug_shutdown, __ATOMIC_ACQUIRE))
        error(-1, NULL);
}

void crisp_web_debug_recover(void)
{
    if (__atomic_load_n(&debug_state, __ATOMIC_ACQUIRE) != DEBUG_PAUSED) return;
    __atomic_store_n(&debug_state, DEBUG_RUNNING, __ATOMIC_RELEASE);
    __atomic_store_n(&debug_command, 0, __ATOMIC_RELEASE);
}

void crisp_web_debug_statement(void)
{
    crisp_web_debug_check_stop();
    const int pause = __atomic_load_n(&debug_command, __ATOMIC_ACQUIRE) == DEBUG_PAUSE;
    const int breakpoint = flags & PAUSE;
    if (!pause && !breakpoint && !debug_step) return;
    debug_step = 0;
    flags &= ~PAUSE;
    /* BBC.h names the interpreter-relative PAGE word at offset 340 vpage. */
    const heapptr page = *(const heapptr *)((const char *)stavar + 340);
    __atomic_store_n(&debug_position, (int32_t)curlin - (int32_t)page, __ATOMIC_RELAXED);
    __atomic_store_n(&debug_state, DEBUG_PAUSED, __ATOMIC_RELEASE);
    for (;;) {
        crisp_web_debug_check_stop();
        const uint32_t command = __atomic_load_n(&debug_command, __ATOMIC_ACQUIRE);
        if (command == DEBUG_CONTINUE || command == DEBUG_STEP) {
            debug_step = command == DEBUG_STEP;
            __atomic_store_n(&debug_state, DEBUG_RUNNING, __ATOMIC_RELEASE);
            __atomic_store_n(&debug_command, 0, __ATOMIC_RELEASE);
            break;
        }
        // A pause sent as TRACE STEP fired is already satisfied.
        if (command == DEBUG_PAUSE) __atomic_store_n(&debug_command, 0, __ATOMIC_RELEASE);
        emscripten_futex_wait(&debug_command, 0, 10);
        trap();
    }
}

void crisp_web_debug_shutdown(void)
{
    __atomic_store_n(&debug_shutdown, 1, __ATOMIC_RELEASE);
    emscripten_futex_wake(&debug_command, 1);
}

EMSCRIPTEN_KEEPALIVE int crisp_sdl_debug_command(uint32_t command)
{
    const uint32_t state = __atomic_load_n(&debug_state, __ATOMIC_ACQUIRE);
    if (state != DEBUG_RUNNING && state != DEBUG_PAUSED) return 0;
    if (command == DEBUG_STOP) {
        crisp_web_debug_shutdown();
        return 1;
    } else {
        if (state == DEBUG_RUNNING ? command != DEBUG_PAUSE
                                  : command != DEBUG_CONTINUE && command != DEBUG_STEP) return 0;
        uint32_t idle = 0;
        if (!__atomic_compare_exchange_n(&debug_command, &idle, command, 0, __ATOMIC_ACQ_REL, __ATOMIC_ACQUIRE))
            return 0;
    }
    emscripten_futex_wake(&debug_command, 1);
    return 1;
}

EMSCRIPTEN_KEEPALIVE uint32_t crisp_sdl_debug_state(void)
{
    return __atomic_load_n(&debug_state, __ATOMIC_ACQUIRE);
}

EMSCRIPTEN_KEEPALIVE int32_t crisp_sdl_debug_position(void)
{
    return __atomic_load_n(&debug_position, __ATOMIC_ACQUIRE);
}
