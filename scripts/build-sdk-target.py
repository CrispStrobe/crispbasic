#!/usr/bin/env python3
# SPDX-License-Identifier: BSD-3-Clause
"""Build CrispBASIC's generated C with a pinned, real Arduino SDK toolchain."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import signal
import stat
import struct
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
RUNTIME = ROOT / "compiler-platforms/sdk"
CONFIG = json.loads((ROOT / "src/compiler/sdk-boards.json").read_text())


def static_ram_limit(board):
    return min(board['ram'], board.get('ramLength', board['ram'])) - board['stackReservation']


def archive(destination, files):
    with zipfile.ZipFile(destination, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in sorted(files.items()):
            item = zipfile.ZipInfo(name, (2020, 1, 1, 0, 0, 0))
            item.compress_type = zipfile.ZIP_DEFLATED
            item.external_attr = 0o644 << 16
            z.writestr(item, data)


def project_files(source, board, debug_lines=False):
    native = lambda p: f"P{'ABC'[p // 16]}{p % 16}" if board['id'] == 'stm32' else str(p)
    cases = "\n".join(f"    case {p}: return {native(p)};" for p in board['inputPins'])
    profile = ("// SPDX-License-Identifier: BSD-3-Clause\n"
               f"#define CRISPBASIC_USB_CONSOLE {int(board['id'] == 'pybadge')}\n"
               "static int crispbasic_native_pin(int pin) {\n    switch (pin) {\n"
               + cases + "\n    default: return -1;\n    }\n}\n")
    flags = ["-fno-strict-aliasing", "-ffunction-sections", "-fdata-sections"]
    if board['id'].startswith('esp32'):
        flags += ["-DARDUINO_USB_CDC_ON_BOOT=0"]
    # These SDKs link newlib-nano. BASIC's number formatting needs its
    # opt-in floating output, while INPUT uses CrispBASIC's own parser.
    if board['id'] in ('stm32', 'microbit-v2'):
        flags += ["-Wl,-u,_printf_float"]
    # A DWARF line table for source debugging. -g adds debug sections only;
    # the flashed image is unchanged.
    if debug_lines:
        flags += ["-g"]
    config = ("[platformio]\ndefault_envs = crispbasic\n\n[env:crispbasic]\n"
              f"platform = {board['platform']}\nboard = {board['board']}\nframework = arduino\n"
              "extra_scripts = post:capture.py\n"
              "monitor_speed = 115200\n"
              f"board_upload.maximum_size = {board['applicationFlash']}\n"
              f"board_upload.maximum_ram_size = {static_ram_limit(board)}\n"
              "build_flags =\n    " + "\n    ".join(flags) + "\n")
    return {
        "src/program.c": source.read_bytes(),
        "src/host.cpp": (RUNTIME / "host.cpp").read_bytes(),
        **({"src/microbit-led-matrix.cpp": (RUNTIME / "microbit-led-matrix.cpp").read_bytes()}
           if board['id'] == 'microbit-v2' else {}),
        "capture.py": (RUNTIME / "capture.py").read_bytes(),
        "include/profile.h": profile.encode(),
        "platformio.ini": config.encode(),
        "board.json": (json.dumps(board, indent=2) + "\n").encode(),
        "LICENSE.crispbasic": (ROOT / "LICENSE").read_bytes(),
        "README.txt": (f"CrispBASIC generated program for {board['name']}\n"
                       f"Build with PlatformIO Core {CONFIG['platformioVersion']}: pio run -e crispbasic\n"
                       f"Console: {board['console']}, 115200 baud.\n"
                       "The source is compiled BASIC, with no BASIC interpreter.\n"
                       "SDK components retain their own third-party licences.\n"
                       "Build success does not establish physical-board execution.\n").encode(),
    }


def firmware_files(build, board):
    """Package every image in the SDK upload contract, including external files."""
    try:
        manifest = json.loads((build / "crispbasic-flash.json").read_text())
    except OSError as error:
        raise ValueError('SDK did not emit its required flash manifest') from error
    if manifest.get('schemaVersion') != 1 or manifest.get('target') != board['id'] or manifest.get('mcu') != board['mcu']:
        raise ValueError('SDK flash manifest does not match the selected board')
    files, images, ranges = {}, [], []
    application_count = 0
    for entry in manifest.get('images', []):
        filename = Path(entry['path'])
        name = filename.name
        kind, role, offset = entry.get('format'), entry.get('role'), entry.get('offset')
        if kind not in ('bin', 'hex', 'uf2') or filename.suffix != '.' + kind or role not in ('application', 'boot-support'):
            raise ValueError('SDK flash manifest contains an invalid image descriptor')
        if name in files:
            raise ValueError('SDK flash images have colliding archive names')
        try:
            data = filename.read_bytes()
        except OSError as error:
            raise ValueError(f'SDK required flash image is missing: {name}') from error
        if not data:
            raise ValueError('SDK emitted an empty flash image')
        if role == 'application':
            application_count += 1
            if kind not in board['formats']:
                raise ValueError('SDK application image has an unexpected format')
            if kind == 'bin' and len(data) > board['applicationFlash']:
                raise ValueError('board-capacity: application image exceeds the flash allocation')
        if kind == 'bin':
            if type(offset) is not int or not 0 <= offset <= 0xffffffff or offset + len(data) > 0x100000000:
                raise ValueError('SDK binary image has an invalid flash address')
            ranges.append((offset, offset + len(data), name))
        elif offset is not None:
            raise ValueError('addressed image formats must retain their embedded addresses')
        files[name] = data
        images.append({'file': name, 'offset': offset, 'format': kind, 'role': role,
                       'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()})
    if application_count != 1:
        raise ValueError('SDK flash manifest must contain exactly one application image')
    ranges.sort()
    for left, right in zip(ranges, ranges[1:]):
        if left[1] > right[0]:
            raise ValueError(f'SDK flash images overlap: {left[2]} and {right[2]}')
    images.sort(key=lambda image: (image['offset'] is None, image['offset'] or 0, image['file']))
    portable = {'schemaVersion': 1, 'target': board['id'], 'mcu': board['mcu'],
                'sdkPlatform': board['platform'], 'images': images,
                'validation': {'status': 'build-only', 'hardware': 'not-run'}}
    if board['id'].startswith('esp32'):
        if len(images) < 4:
            raise ValueError('ESP32 SDK omitted required boot-support flash images')
        arguments = ['--chip', board['mcu'], 'write_flash']
        for image in images:
            arguments += [hex(image['offset']), image['file']]
        portable['upload'] = {'tool': 'esptool', 'args': arguments,
                              'note': 'Supply --port for the intended board before write_flash.'}
    files['flash.json'] = (json.dumps(portable, indent=2) + '\n').encode()
    return files


def inspect_elf(data, board):
    if len(data) < 52 or data[:6] != b'\x7fELF\x01\x01' or struct.unpack_from('<H', data, 18)[0] != board['machine']:
        raise ValueError('SDK produced an ELF for an unexpected CPU or byte order')
    offset = struct.unpack_from('<I', data, 32)[0]
    size, count = struct.unpack_from('<HH', data, 46)
    if size < 40 or offset + count * size > len(data):
        raise ValueError('SDK produced a malformed ELF section table')
    flash = ram = 0
    for i in range(count):
        _, kind, flags, address, position, length = struct.unpack_from('<6I', data, offset + i * size)
        if kind != 8 and position + length > len(data):
            raise ValueError('ELF section points outside the artifact')
        if flags & 2:
            if kind != 8: flash += length
            if 'ramOrigin' in board:
                # ESP SDK flash sections may carry SHF_WRITE. Conversely,
                # constants in DRAM consume RAM without requiring SHF_WRITE.
                # Use the SDK linker address window for this separate DRAM bank.
                start = board['ramOrigin']
                end = start + board.get('ramLength', board['ram'])
                if address < end and address + length > start:
                    if address < start or address + length > end:
                        raise ValueError('board-capacity: allocated section crosses the DRAM bank')
                    ram += length
            elif flags & 1:
                ram += length
    if flash > board['applicationFlash'] or ram > static_ram_limit(board):
        raise ValueError(f"board-capacity: {flash} flash bytes and {ram} static RAM bytes exceed board limits")
    return {'flashBytes': flash, 'staticRamBytes': ram, 'flashLimitBytes': board['applicationFlash'],
            'staticRamLimitBytes': static_ram_limit(board),
            'reservedStackBytes': board['stackReservation'], 'numericFormat': 'binary64'}


def check_output_paths(inputs, destinations):
    def identity(file):
        try:
            info = file.stat()
        except FileNotFoundError:
            return file.resolve(), None
        return file.resolve(), (info.st_dev, info.st_ino)

    paths, inodes = set(), set()
    for file in inputs:
        canonical, inode = identity(file)
        paths.add(canonical)
        if inode is not None:
            inodes.add(inode)
    output_paths, output_inodes = set(), set()
    for destination in destinations:
        canonical, inode = identity(destination)
        if canonical in paths or (inode is not None and inode in inodes):
            raise ValueError(f'artifact output must not overwrite the source or another SDK input: {destination}')
        if canonical in output_paths or (inode is not None and inode in output_inodes):
            raise ValueError(f'SDK artifact paths must be distinct: {destination}')
        output_paths.add(canonical)
        if inode is not None:
            output_inodes.add(inode)
        try:
            mode = destination.lstat().st_mode
        except FileNotFoundError:
            continue
        if not (stat.S_ISREG(mode) or stat.S_ISLNK(mode)):
            raise ValueError(f'SDK artifact output must be a regular file or symlink: {destination}')


def artifact_record(staged, destination, format_name):
    digest = hashlib.sha256()
    size = 0
    with staged.open('rb') as stream:
        for chunk in iter(lambda: stream.read(64 * 1024), b''):
            digest.update(chunk)
            size += len(chunk)
    if not size:
        raise ValueError('empty build product')
    return {'path': str(destination), 'bytes': size, 'format': format_name, 'sha256': digest.hexdigest()}


class BuildCancelled(RuntimeError):
    code = 'build-cancelled'


class BuildCancellation:
    def __init__(self):
        self.requested = False
        self.waiting = False

    def request(self, *_):
        if self.requested:
            return
        self.requested = True
        if self.waiting:
            self.check()

    def check(self):
        if self.requested:
            raise BuildCancelled('SDK build cancelled')

    def run_platformio(self, command, *, launcher_owns_group, timeout, **options):
        self.check()
        owns_group = os.name == 'posix' and not launcher_owns_group
        with subprocess.Popen(command, start_new_session=owns_group, **options) as process:
            self.waiting = True
            try:
                self.check()
                return process.wait(timeout=timeout)
            finally:
                self.waiting = False
                # A standalone builder owns the new session. Under Node the
                # launcher owns the group, so Python stops and reaps its child.
                if owns_group and process.returncode != 0:
                    try:
                        os.killpg(process.pid, signal.SIGKILL)
                    except ProcessLookupError:
                        pass
                elif process.returncode is None:
                    process.kill()


class OutputRollbackError(RuntimeError):
    code = 'output-rollback-failed'

    def __init__(self, directory, diagnostics):
        super().__init__(f'SDK publication could not restore every output. Recovery files are in {directory}')
        self.diagnostics = diagnostics


def entry_state(file):
    try:
        info = file.lstat()
    except FileNotFoundError:
        return None
    return info.st_dev, info.st_ino, info.st_mode, info.st_size, info.st_mtime_ns


def publish_products(products, inputs, check_cancelled):
    check_cancelled()
    destinations = [destination for _, destination, _ in products]
    check_output_paths(inputs, destinations)
    if len(products) == 1:
        staged, destination, _ = products[0]
        staged.replace(destination)
        return []

    originals = {destination: entry_state(destination) for destination in destinations}
    recovery = Path(tempfile.mkdtemp(prefix='.crispbasic-sdk-recovery-', dir=destinations[0].parent))
    changes = []
    try:
        # Keep the primary package in place until its companions are ready.
        for index, (staged, destination, _) in enumerate(products[1:] + products[:1]):
            check_cancelled()
            check_output_paths(inputs, destinations)
            if entry_state(destination) != originals[destination]:
                raise ValueError(f'SDK output changed before publication: {destination}')
            staged_state = entry_state(staged)
            backup = recovery / f'original-{index}' if originals[destination] is not None else None
            if backup is not None:
                destination.replace(backup)
            changes.append((destination, backup, staged_state))
            staged.replace(destination)
        check_cancelled()
    except (OSError, ValueError, RuntimeError) as error:
        diagnostics = []
        for destination, backup, staged_state in reversed(changes):
            try:
                current = entry_state(destination)
                if current is not None and current != staged_state:
                    if backup is not None:
                        raise ValueError('Another writer replaced this output during publication')
                    continue
                if backup is not None:
                    backup.replace(destination)
                elif current is not None:
                    destination.unlink()
            except (OSError, ValueError) as cause:
                diagnostics.append({'path': str(destination), 'backup': str(backup) if backup else None,
                                    'message': str(cause)})
        if diagnostics:
            raise OutputRollbackError(recovery, diagnostics) from error
        shutil.rmtree(recovery, ignore_errors=True)
        raise
    try:
        shutil.rmtree(recovery)
    except OSError:
        # All replacements succeeded. Report retained recovery files separately.
        return [str(backup) for _, backup, _ in changes if backup and (backup.exists() or backup.is_symlink())]
    return []


def main(cancellation=None):
    cancellation = cancellation or BuildCancellation()
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('source', type=Path)
    p.add_argument('--target', choices=CONFIG['boards'], required=True)
    p.add_argument('-o', '--output', type=Path, required=True)
    p.add_argument('--platformio', default=os.environ.get('PLATFORMIO', 'pio'))
    p.add_argument('--timeout-ms', type=int, default=600000)
    p.add_argument('--emit-project', action='store_true')
    p.add_argument('--protect-input', type=Path, action='append', default=[])
    p.add_argument('--launcher-owns-process-group', action='store_true', help=argparse.SUPPRESS)
    p.add_argument('--debug-lines', action='store_true', help='build with -g for a DWARF line table')
    args = p.parse_args()
    if not 1 <= args.timeout_ms <= 3600000: p.error('timeout must be in 1..3600000 milliseconds')
    source = args.source.resolve()
    # Resolve relative spelling without following the destination's final link.
    output = Path(os.path.abspath(args.output))
    if output.suffix != '.zip': p.error('SDK output must be a .zip firmware/project package')
    board = CONFIG['boards'][args.target]
    destinations = [output] if args.emit_project else [output, output.with_suffix('.elf'),
                   output.with_suffix('.project.zip'), output.with_suffix('.board.json')]
    inputs = [source, *args.protect_input, ROOT / 'LICENSE', ROOT / 'src/compiler/sdk-boards.json',
              RUNTIME / 'host.cpp', RUNTIME / 'capture.py']
    if args.target == 'microbit-v2':
        inputs.append(RUNTIME / 'microbit-led-matrix.cpp')
    check_output_paths(inputs, destinations)
    output.parent.mkdir(parents=True, exist_ok=True)
    commands, resources = [], None
    with tempfile.TemporaryDirectory(prefix='.crispbasic-sdk-', dir=output.parent) as temporary:
        work = Path(temporary)
        files = project_files(source, board, args.debug_lines)
        for name, data in files.items():
            item = work / name; item.parent.mkdir(parents=True, exist_ok=True); item.write_bytes(data)
        if not args.emit_project:
            command = [args.platformio, 'run', '-e', 'crispbasic', '--project-dir', str(work)]
            commands.append({'executable': command[0], 'args': command[1:]})
            # Logs go to files so an SDK process cannot exhaust Python memory.
            logpath = work / 'build.log'
            with logpath.open('wb') as log:
                returncode = cancellation.run_platformio(
                    command, launcher_owns_group=args.launcher_owns_process_group, stdout=log,
                    stderr=subprocess.STDOUT, timeout=args.timeout_ms / 1000)
            cancellation.check()
            if returncode:
                with logpath.open('rb') as log:
                    log.seek(max(0, logpath.stat().st_size - 32768)); diagnostic = log.read().decode(errors='replace')
                raise RuntimeError(f"SDK build failed ({returncode})\n{diagnostic}")
            build = work / '.pio/build/crispbasic'
            elf = build / 'firmware.elf'
            elf_bytes = elf.read_bytes()
            resources = inspect_elf(elf_bytes, board)
            firmware = firmware_files(build, board)
            firmware['board.json'] = files['board.json']
            firmware['LICENSE.crispbasic'] = files['LICENSE.crispbasic']
            firmware['README.txt'] = files['README.txt'] + (
                '\nflash.json lists all required images, addresses and SHA-256 digests.\n'
                'The matching .project.zip can rebuild and upload using: pio run -e crispbasic -t upload\n'
                'For an ESP32-family board, flash.json also records esptool arguments; select the serial port explicitly.\n'
            ).encode()
        staging = work / 'publish'
        staging.mkdir()
        project = staging / 'project.zip'
        archive(project, files)
        products = [(project, output, 'project-zip')]
        if not args.emit_project:
            bundle, elf, profile = (staging / name for name in ('firmware.zip', 'firmware.elf', 'board.json'))
            archive(bundle, firmware)
            elf.write_bytes(elf_bytes)
            profile.write_bytes(files['board.json'])
            products = [(bundle, output, 'firmware-zip'), (elf, destinations[1], 'elf'),
                        (project, destinations[2], 'project-zip'), (profile, destinations[3], 'board-json')]
        artifacts = [artifact_record(*product) for product in products]
        retained_backups = publish_products(products, inputs, cancellation.check)
    return {'schemaVersion': 1, 'target': args.target, 'toolchain': 'platformio-arduino',
            'status': 'project' if args.emit_project else 'built', 'artifacts': artifacts,
            'resources': resources, 'commands': commands,
            **({'retainedOutputBackups': retained_backups} if retained_backups else {}),
            'validation': {'status': 'project-only' if args.emit_project else 'build-only',
                           'simulator': 'not-run', 'hardware': 'not-run'}}


if __name__ == '__main__':
    cancellation = BuildCancellation()
    signal.signal(signal.SIGTERM, cancellation.request)
    signal.signal(signal.SIGINT, cancellation.request)
    try:
        print(json.dumps(main(cancellation)))
    except (OSError, ValueError, RuntimeError, subprocess.TimeoutExpired) as error:
        code = ('toolchain-unavailable' if isinstance(error, FileNotFoundError)
                else 'build-timeout' if isinstance(error, subprocess.TimeoutExpired)
                else getattr(error, 'code', 'build-failed'))
        diagnostic = {'code': code, 'message': str(error)}
        if isinstance(error, OutputRollbackError):
            diagnostic['diagnostics'] = error.diagnostics
        print(json.dumps({'status': 'error', 'error': diagnostic}))
        sys.exit(1)
