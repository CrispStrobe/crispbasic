import datetime
import json
import pathlib
import subprocess
import sys
import time

repo = pathlib.Path('/workspace/scratch/feec7adc560f/crispbasic')
directory = pathlib.Path('/workspace/scratch/feec7adc560f/qualification')
name, *command = sys.argv[1:]
directory.mkdir(exist_ok=True)
git = lambda *args: subprocess.check_output(['git', '-C', str(repo), *args], text=True).strip()
receipt = {'name': name, 'command': command, 'cwd': str(repo),
           'commit': git('rev-parse', 'HEAD'), 'tree': git('rev-parse', 'HEAD^{tree}'),
           'gitStatus': git('status', '--porcelain'),
           'startedAt': datetime.datetime.now(datetime.timezone.utc).isoformat()}
start = time.monotonic()
with (directory / (name + '.log')).open('wb') as log:
    result = subprocess.run(command, cwd=repo, stdout=log, stderr=subprocess.STDOUT)
receipt.update(exitCode=result.returncode, elapsedSeconds=time.monotonic() - start,
               finishedAt=datetime.datetime.now(datetime.timezone.utc).isoformat())
(directory / (name + '.json')).write_text(json.dumps(receipt, indent=2) + '\n')
print(json.dumps(receipt))
sys.exit(result.returncode)
