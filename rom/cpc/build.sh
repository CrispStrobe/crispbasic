#!/bin/sh
# Build CrispBASIC CPC: the generic BBCZ80 interpreter (zlib, R.T. Russell)
# converted to sdasz80 syntax, plus the CPC platform layer (src/cpc.s,
# BSD-3-Clause), as a 16 KiB upper ROM for slot 0.
#
#   rom/cpc/build.sh                 -> rom/cpc/build/crispbasic-cpc.rom
#
# Needs SDCC (sdasz80, sdldz80, makebin), Python 3 and git. BBCZ80 is fetched
# at the pinned commit unless BBCZ80 points at a checkout.
set -eu
cd "$(dirname "$0")"
BBCZ80_COMMIT=1e932b5ad88e13edda54c785d0ce26ff6fa42089
mkdir -p build
if [ -z "${BBCZ80:-}" ]; then
    BBCZ80=build/BBCZ80
    if [ ! -d "$BBCZ80/.git" ]; then
        git clone -q https://github.com/rtrussell/BBCZ80 "$BBCZ80"
    fi
    git -C "$BBCZ80" -c advice.detachedHead=false checkout -q "$BBCZ80_COMMIT"
fi
for m in MAIN EXEC EVAL MATH; do
    python3 -I tools/m80tosdas.py "$BBCZ80/src/$m.Z80" "build/$(echo $m | tr A-Z a-z).s"
done
python3 -I tools/m80tosdas.py "$BBCZ80/src/DATA.Z80" build/data.s _DATA
# zlib licence, clause 2: altered versions are plainly marked. The name
# "BBC BASIC" is not transferable to a derived work.
python3 -I tools/mark-altered.py build/main.s
for m in main exec eval math data; do sdasz80 -plosgff -o "build/$m.rel" "build/$m.s"; done
sdasz80 -plosgff -o build/cpc.rel src/cpc.s
sdldz80 -n -m -i build/crispbasic-cpc.ihx -b _HEADER=0xC000 -b _CODE=0xC009 -b _DATA=0x4000 \
    build/main.rel build/exec.rel build/eval.rel build/math.rel build/data.rel build/cpc.rel >/dev/null
makebin -s 65536 build/crispbasic-cpc.ihx build/crispbasic-cpc.full
tail -c 16384 build/crispbasic-cpc.full > build/crispbasic-cpc.rom
python3 -I tools/check-layout.py build/crispbasic-cpc.map
echo "build/crispbasic-cpc.rom: $(wc -c < build/crispbasic-cpc.rom | tr -d ' ') bytes"
