#!/bin/bash
# SPDX-License-Identifier: BSD-3-Clause
set -eu
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)'; then
    echo "Run Selection needs Node.js 22 or later. You can also paste the program into run.html." >&2
    exit 1
fi
exec node "$(dirname "$0")/runtime/selection.mjs"
