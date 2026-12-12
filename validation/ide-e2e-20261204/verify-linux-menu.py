#!/usr/bin/env python3
# SPDX-License-Identifier: BSD-3-Clause
"""Measure SDLIDE's Run menu on an isolated X11 display with real XTest input."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import signal
import statistics
import subprocess
import time

from PIL import Image
from Xlib import X, XK, display, error, protocol
from Xlib.ext import xtest


RUN_MENU = (251, 9)
MENU_REGION = (245, 33, 180, 90)
EXPECTED_CHILD = 'a549acab8c38cb9edbf3b7ff59e13cf3795a4fc0c0cac38eb286863d2abc11dd'


def until(get, description, seconds=15):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        value = get()
        if value is not None:
            return value
        time.sleep(0.002)
    raise RuntimeError(f'Timed out waiting for {description}')


def run(package, output, reference):
    output.mkdir()
    runtime = package / 'Resources/runtime'
    state = output / 'state'
    if reference:
        work = state / 'Workspace'
        work.mkdir(parents=True)
        fixture = work / 'hello.bbc'
        fixture.write_bytes((package / 'Resources/hello.bbc').read_bytes())
        command = [runtime / 'bbcsdl', runtime / 'examples/tools/SDLIDE.bbc', '-t', fixture]
    else:
        work = state / 'SDLIDE/Workspace'
        command = [package / 'CrispBASIC SDLIDE']
    home = output / 'home'
    home.mkdir()
    env = dict(os.environ, HOME=str(home), SDL_VIDEODRIVER='x11', SDL_RENDER_DRIVER='software',
               SDL_AUDIODRIVER='dummy', CRISPBASIC_IDE_PREVIEW_HOME=str(state))
    env.pop('CRISPBASIC_IDE_PREVIEW_HEADLESS', None)
    x11 = display.Display()
    root = x11.screen().root

    def find_window():
        for window in root.query_tree().children:
            try:
                if 'SDLIDE' in (window.get_wm_name() or '') and window.get_attributes().map_state == X.IsViewable:
                    return window
            except error.BadWindow:
                # SDL can destroy a temporary startup window between queries.
                continue
        return None

    def capture(window):
        return window.get_image(*MENU_REGION, X.ZPixmap, 0xFFFFFFFF).data

    def save_frame(data, name):
        Image.frombytes('RGB', MENU_REGION[2:], data, 'raw', 'BGRX').save(output / name)

    def move(window, point):
        screen = root.translate_coords(window, *point)
        xtest.fake_input(x11, X.MotionNotify, x=screen.x, y=screen.y)
        x11.sync()

    def click():
        xtest.fake_input(x11, X.ButtonPress, 1)
        xtest.fake_input(x11, X.ButtonRelease, 1)
        x11.flush()

    def send_key(name):
        key = x11.keysym_to_keycode(XK.string_to_keysym(name))
        xtest.fake_input(x11, X.KeyPress, key)
        xtest.fake_input(x11, X.KeyRelease, key)
        x11.sync()

    with (output / 'process.log').open('wb') as log:
        start = time.monotonic()
        child = subprocess.Popen(command, cwd=output, env=env, stdout=log, stderr=log, start_new_session=True)
        try:
            window = until(find_window, 'SDLIDE window', 120)
            window_ms = (time.monotonic() - start) * 1000
            if not reference:
                launch_log = state / 'SDLIDE/launch.log'
                until(lambda: True if launch_log.exists() and 'ready SDLIDE' in launch_log.read_text() else None,
                      'compiled editor input readiness', 120)
            window.set_input_focus(X.RevertToParent, X.CurrentTime)
            # Move the mouse to the Run label before timing the button.
            move(window, RUN_MENU)
            time.sleep(0.6)
            samples = []
            for index in range(6):
                closed = capture(window)
                candidate = None
                changed = 0

                def visible_menu():
                    nonlocal candidate, changed
                    current = capture(window)
                    now = time.monotonic()
                    if current == closed:
                        candidate = None
                        return None
                    if current != candidate:
                        candidate, changed = current, now
                    if now - changed >= 0.025:
                        return (changed - clicked) * 1000
                    return None

                clicked = time.monotonic()
                click()
                samples.append(round(until(visible_menu, f'Run menu sample {index + 1}'), 2))
                save_frame(candidate, 'run-menu.png')
                save_frame(closed, 'closed-menu.png')
                if index + 1 != 6:
                    move(window, (550, 170))
                    click()
                    until(lambda: True if capture(window) != candidate else None, 'Run menu to close')
                    move(window, RUN_MENU)
                    time.sleep(0.05)
            send_key('r')
            bitmap = work / 'chained.bmp'
            until(lambda: True if bitmap.exists() and hashlib.sha256(bitmap.read_bytes()).hexdigest() == EXPECTED_CHILD else None,
                  'child program screenshot', 25)
            # The fixture waits three seconds after drawing before it quits.
            time.sleep(3.1)
            window.send_event(protocol.event.ClientMessage(window=window, client_type=x11.intern_atom('WM_PROTOCOLS'),
                data=(32, [x11.intern_atom('WM_DELETE_WINDOW'), X.CurrentTime, 0, 0, 0])))
            x11.flush()
            assert child.wait(timeout=20) == 0
        finally:
            if child.poll() is None:
                os.killpg(child.pid, signal.SIGTERM)
                try:
                    child.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    os.killpg(child.pid, signal.SIGKILL)
                    child.wait()
            x11.close()

    return {'windowMs': round(window_ms, 2), 'coldRunMenuMs': samples[0], 'warmRunMenuMs': samples[1:],
            'warmMedianMs': statistics.median(samples[1:]), 'childSha256': EXPECTED_CHILD}


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('package', type=Path)
    args.add_argument('output', type=Path)
    args.add_argument('--reference', action='store_true')
    options = args.parse_args()
    output = options.output.resolve()
    result = run(options.package.resolve(), output, options.reference)
    (output / 'summary.json').write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps(result))


if __name__ == '__main__':
    main()
