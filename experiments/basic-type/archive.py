"""Package the offline editor and standalone font from a completed build."""
from argparse import ArgumentParser
from pathlib import Path
from shutil import copyfile
from zipfile import ZIP_DEFLATED, ZipFile

here = Path(__file__).resolve().parent
dist = here.parents[1] / ".build" / "basic-type"
files = [dist / name for name in (
    "CrispBASICFont-Desktop.ttf", "CrispBASIC-Examples.docx", "CrispBASIC-Worksheet.docx",
    "CrispBASICFont.woff2",
    "index.html", "standalone.html", "run.html",
    "LICENSE.txt", "HarfBuzz-LICENSE.txt", "harfbuzzjs-LICENSE.txt")]
files += [dist / "BBCSDL-LICENSE.txt", *sorted((dist / "wasm-licenses").glob("*.txt"))]
offline = [here / "Run-Selection.command"] + [dist / "runtime" / name for name in
    ("selection.mjs", "worker.mjs", "crispbasic.mjs", "crispbasic.wasm")]
files += [here / "START-HERE.txt", here / "Apply-CrispBASIC-Font.command",
          *sorted((here / "examples").glob("*.bas"))]
if __name__ == "__main__":
    parser = ArgumentParser()
    parser.add_argument('--site', type=Path, help='Stage a static demo in a new directory')
    site = parser.parse_args().site
    archive = dist.parent / "CrispBASICFont.zip"
    with ZipFile(archive.with_suffix(".tmp"), "w", ZIP_DEFLATED) as out:
        for path in files + offline:
            name = path.relative_to(here) if path.is_relative_to(here) else path.relative_to(dist)
            out.write(path, Path("CrispBASICFont") / name)
    archive.with_suffix(".tmp").replace(archive)
    print(archive)
    if site:
        # Only publish the distribution. Local reports and private inputs
        # must never follow the build directory into the public site.
        site.mkdir(parents=True)
        for path in files:
            if not path.is_relative_to(dist):
                continue
            dest = site / path.relative_to(dist)
            dest.parent.mkdir(parents=True, exist_ok=True)
            copyfile(path, dest)
        # Keep the original standalone TTF URL available to existing shapers.
        # The offline kit offers a single installable TTF. Its editor embeds
        # the full runtime and standalone.html uses the WOFF2.
        copyfile(dist / 'CrispBASICFont.ttf', site / 'CrispBASICFont.ttf')
        copyfile(archive, site / archive.name)
        (site / '.nojekyll').touch()
        index = site / 'index.html'
        index.write_text(index.read_text().replace('<!-- archive -->',
            '<a download href="CrispBASICFont.zip">↓ Offline kit (.zip)</a>'))
        print(site)
